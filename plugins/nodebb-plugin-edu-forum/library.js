'use strict';

const db = require.main.require('./src/database');
const groups = require.main.require('./src/groups');
const topics = require.main.require('./src/topics');
const user = require.main.require('./src/user');
const routeHelpers = require.main.require('./src/routes/helpers');

const TEACHER_GROUP = 'اساتید';
const STUDENT_GROUP = 'دانش‌آموزان';

const plugin = {};

async function ensureAdmin(req, res, next) {
	if (!req.uid) {
		return res.status(401).json({ error: 'لطفاً ابتدا وارد شوید.' });
	}
	const isAdmin = await user.isAdministrator(req.uid);
	if (!isAdmin) {
		return res.status(403).json({ error: 'فقط مدیر انجمن به این بخش دسترسی دارد.' });
	}
	return next();
}

async function renderAdminPage(req, res) {
	const uids = await db.getSortedSetRevRange('users:joindate', 0, 199);
	const [usersData, teacherFlags, studentFlags, adminFlags] = await Promise.all([
		user.getUsersFields(uids, ['uid', 'username', 'fullname', 'banned', 'mutedUntil', 'postcount', 'joindate']),
		uids.length ? groups.isMembers(uids, TEACHER_GROUP) : [],
		uids.length ? groups.isMembers(uids, STUDENT_GROUP) : [],
		uids.length ? user.isAdministrator(uids) : [],
	]);

	const now = Date.now();
	const usersList = usersData.map((u, idx) => {
		const isAdmin = Array.isArray(adminFlags) ? adminFlags[idx] : false;
		const isTeacher = teacherFlags[idx];
		const isStudent = studentFlags[idx];
		let roleLabel = 'کاربر';
		let roleKey = 'none';
		if (isAdmin) {
			roleLabel = 'مدیر کل';
			roleKey = 'admin';
		} else if (isTeacher) {
			roleLabel = 'استاد';
			roleKey = 'teacher';
		} else if (isStudent) {
			roleLabel = 'دانش‌آموز';
			roleKey = 'student';
		}
		return {
			uid: u.uid,
			username: u.username,
			fullname: u.fullname || u.username,
			roleLabel,
			roleKey,
			isAdmin,
			banned: Boolean(u.banned),
			muted: Boolean(u.mutedUntil && Number(u.mutedUntil) > now),
			postcount: u.postcount || 0,
		};
	});

	res.render('admin/plugins/edu-forum', {
		title: 'مدیریت دانش‌آموزان و اساتید',
		users: usersList,
	});
}

plugin.init = async function (params) {
	const { router, middleware, app } = params;

	// Closed-forum mode: guests must log in before viewing categories, topics, or files
	app.use((req, res, next) => {
		const isLoggedIn = Boolean(req.uid || (req.session && req.session.passport && req.session.passport.user));
		if (isLoggedIn) {
			return next();
		}
		const p = req.path || '/';
		const allowedPrefixes = [
			'/login',
			'/reset',
			'/assets/',
			'/api/config',
			'/api/login',
			'/api/v3/utilities/login',
			'/socket.io',
			'/favicon.ico',
			'/robots.txt',
		];
		if (allowedPrefixes.some(prefix => p === prefix || p.startsWith(prefix))) {
			return next();
		}
		if (p.startsWith('/api/')) {
			return res.status(401).json({ error: 'برای مشاهده انجمن باید وارد حساب کاربری خود شوید.' });
		}
		return res.redirect('/login');
	});

	routeHelpers.setupAdminPageRoute(router, '/admin/plugins/edu-forum', renderAdminPage);

	router.post('/api/edu-forum/accept', middleware.ensureLoggedIn, async (req, res, next) => {
		try {
			const tid = parseInt(req.body.tid, 10);
			const pid = parseInt(req.body.pid, 10);
			if (!tid || !pid) {
				return res.status(400).json({ error: 'شناسه تاپیک یا پاسخ نامعتبر است.' });
			}

			const topicData = await topics.getTopicFields(tid, ['tid', 'uid', 'acceptedPid', 'mainPid']);
			if (!topicData || !topicData.tid) {
				return res.status(404).json({ error: 'تاپیک پیدا نشد.' });
			}
			if (parseInt(topicData.mainPid, 10) === pid) {
				return res.status(400).json({ error: 'پست اول تاپیک نمی‌تواند به عنوان پاسخ برتر انتخاب شود.' });
			}

			const [isAdmin, isTeacher] = await Promise.all([
				user.isAdministrator(req.uid),
				groups.isMember(req.uid, TEACHER_GROUP),
			]);
			const isAuthor = parseInt(topicData.uid, 10) === parseInt(req.uid, 10);

			if (!isAuthor && !isAdmin && !isTeacher) {
				return res.status(403).json({ error: 'شما مجوز تایید پاسخ در این تاپیک را ندارید.' });
			}

			const currentlyAccepted = parseInt(topicData.acceptedPid, 10);
			const newAcceptedPid = currentlyAccepted === pid ? 0 : pid;

			if (newAcceptedPid) {
				await db.setObjectField(`topic:${tid}`, 'acceptedPid', String(newAcceptedPid));
			} else {
				await db.deleteObjectField(`topic:${tid}`, 'acceptedPid');
			}

			return res.json({
				status: 'ok',
				tid,
				acceptedPid: newAcceptedPid || null,
				isSolved: Boolean(newAcceptedPid),
			});
		} catch (err) {
			return next(err);
		}
	});

	router.post('/api/admin/edu-forum/users', middleware.ensureLoggedIn, ensureAdmin, async (req, res, next) => {
		try {
			const username = String(req.body.username || '').trim();
			const fullname = String(req.body.fullname || '').trim();
			const password = String(req.body.password || '');
			const role = req.body.role === 'teacher' ? 'teacher' : 'student';

			if (!username || !password || password.length < 6) {
				return res.status(400).json({ error: 'نام کاربری و رمز عبور (حداقل ۶ کاراکتر) الزامی است.' });
			}

			const existingUid = await user.getUidByUsername(username);
			if (existingUid) {
				return res.status(409).json({ error: 'این نام کاربری قبلاً ثبت شده است.' });
			}

			const email = `${username.toLowerCase().replace(/[^a-z0-9._-]/g, '') || 'user'}@eduforum.local`;
			const uid = await user.create({
				username,
				email,
				password,
				fullname: fullname || username,
			});

			const groupName = role === 'teacher' ? TEACHER_GROUP : STUDENT_GROUP;
			await groups.join([groupName], uid);
			await user.setUserField(uid, 'groupTitle', JSON.stringify([groupName]));
			await user.setUserField(uid, 'email:confirmed', 1);

			return res.json({
				status: 'ok',
				uid,
				username,
				fullname: fullname || username,
				role,
			});
		} catch (err) {
			return next(err);
		}
	});

	router.post('/api/admin/edu-forum/users/action', middleware.ensureLoggedIn, ensureAdmin, async (req, res, next) => {
		try {
			const targetUid = parseInt(req.body.uid, 10);
			const action = String(req.body.action || '');
			if (!targetUid || targetUid === 1) {
				return res.status(400).json({ error: 'کاربر نامعتبر است.' });
			}

			if (action === 'ban') {
				await user.bans.ban(targetUid, 0, 'مسدود شده توسط مدیر انجمن');
			} else if (action === 'unban') {
				await user.bans.unban(targetUid);
			} else if (action === 'mute') {
				const oneWeek = Date.now() + 7 * 24 * 60 * 60 * 1000;
				await user.setUserField(targetUid, 'mutedUntil', oneWeek);
			} else if (action === 'unmute') {
				await user.setUserField(targetUid, 'mutedUntil', 0);
			} else if (action === 'set-teacher') {
				await groups.leave([STUDENT_GROUP], targetUid);
				await groups.join([TEACHER_GROUP], targetUid);
				await user.setUserField(targetUid, 'groupTitle', JSON.stringify([TEACHER_GROUP]));
			} else if (action === 'set-student') {
				await groups.leave([TEACHER_GROUP], targetUid);
				await groups.join([STUDENT_GROUP], targetUid);
				await user.setUserField(targetUid, 'groupTitle', JSON.stringify([STUDENT_GROUP]));
			} else {
				return res.status(400).json({ error: 'عملیات نامعتبر است.' });
			}

			return res.json({ status: 'ok' });
		} catch (err) {
			return next(err);
		}
	});
};

plugin.addAdminNavigation = async function (header) {
	header.plugins.push({
		route: '/plugins/edu-forum',
		icon: 'fa-user-graduate',
		name: 'مدیریت دانش‌آموزان و اساتید',
	});
	return header;
};

plugin.protectExternalUploads = async function ({ req, res }) {
	const reqPath = req.path || '';
	if (!reqPath.startsWith('/uploads/files')) {
		return;
	}
	res.setHeader('X-Robots-Tag', 'noindex, nofollow');
	const referer = req.get('referer');
	const host = req.get('host');
	if (referer && host) {
		try {
			const refHost = new URL(referer).host;
			if (refHost !== host) {
				res.status(403).json({ error: 'اشتراک‌گذاری مستقیم فایل‌ها در خارج از انجمن مجاز نیست.' });
			}
		} catch (e) {
			// ignore malformed referer
		}
	}
};

plugin.enrichPostsWithRoleAndAccepted = async function (hookData) {
	const { posts } = hookData;
	if (!Array.isArray(posts) || !posts.length) {
		return hookData;
	}

	const uids = [...new Set(posts.map(p => p && p.uid).filter(Boolean))];
	const tids = [...new Set(posts.map(p => p && p.tid).filter(Boolean))];

	const [teacherFlags, studentFlags, topicAcceptedList] = await Promise.all([
		uids.length ? groups.isMembers(uids, TEACHER_GROUP) : [],
		uids.length ? groups.isMembers(uids, STUDENT_GROUP) : [],
		tids.length ? db.getObjectsFields(tids.map(tid => `topic:${tid}`), ['acceptedPid', 'mainPid']) : [],
	]);

	const teacherSet = new Set();
	const studentSet = new Set();
	uids.forEach((u, idx) => {
		if (teacherFlags[idx]) teacherSet.add(String(u));
		if (studentFlags[idx]) studentSet.add(String(u));
	});

	const topicMeta = new Map();
	tids.forEach((tid, idx) => {
		topicMeta.set(String(tid), topicAcceptedList[idx] || {});
	});

	posts.forEach((post) => {
		if (!post) return;
		const isTeacher = teacherSet.has(String(post.uid));
		const isStudent = studentSet.has(String(post.uid));
		post.isTeacher = isTeacher;
		post.isStudent = !isTeacher && isStudent;
		post.eduRole = isTeacher ? 'teacher' : (isStudent ? 'student' : '');

		const meta = topicMeta.get(String(post.tid)) || {};
		post.isMainPost = String(post.pid) === String(meta.mainPid);
		post.isAcceptedAnswer = Boolean(meta.acceptedPid && String(post.pid) === String(meta.acceptedPid));
	});

	return hookData;
};

plugin.enrichTopicWithAccepted = async function (hookData) {
	const { topic, uid } = hookData;
	if (!topic) {
		return hookData;
	}

	topic.isSolved = Boolean(topic.acceptedPid);
	if (uid) {
		const [isAdmin, isTeacher] = await Promise.all([
			user.isAdministrator(uid),
			groups.isMember(uid, TEACHER_GROUP),
		]);
		topic.canAcceptAnswer = String(topic.uid) === String(uid) || isAdmin || isTeacher;
	} else {
		topic.canAcceptAnswer = false;
	}

	return hookData;
};

plugin.enrichTopicsList = async function (hookData) {
	const { topics: topicList } = hookData;
	if (!Array.isArray(topicList) || !topicList.length) {
		return hookData;
	}
	topicList.forEach((t) => {
		if (t) {
			t.isSolved = Boolean(t.acceptedPid);
		}
	});
	return hookData;
};

module.exports = plugin;

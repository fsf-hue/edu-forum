'use strict';

const db = require.main.require('./src/database');
const groups = require.main.require('./src/groups');
const topics = require.main.require('./src/topics');
const user = require.main.require('./src/user');

const TEACHER_GROUP = 'اساتید';
const STUDENT_GROUP = 'دانش‌آموزان';

const plugin = {};

plugin.init = async function (params) {
	const { router, middleware } = params;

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
};

plugin.addRegistrationRoleField = async function (hookData) {
	const html = `
		<div class="edu-role-selector d-flex gap-2">
			<label class="edu-role-option flex-fill">
				<input type="radio" name="eduRole" value="student" checked />
				<span class="edu-role-card">
					<i class="fa fa-user-graduate text-primary"></i>
					<strong>دانش‌آموز</strong>
					<small>طرح سوال و دریافت پاسخ</small>
				</span>
			</label>
			<label class="edu-role-option flex-fill">
				<input type="radio" name="eduRole" value="teacher" />
				<span class="edu-role-card">
					<i class="fa fa-chalkboard-user text-success"></i>
					<strong>استاد / مدرس</strong>
					<small>پاسخ‌گویی و راهنمایی</small>
				</span>
			</label>
		</div>
	`;

	hookData.templateData.regFormEntry.push({
		label: 'نقش شما در انجمن',
		html,
		styleName: 'edu-role-entry',
	});

	return hookData;
};

plugin.assignRoleOnCreate = async function (hookData) {
	try {
		const uid = hookData && hookData.user && hookData.user.uid;
		if (!uid) {
			return;
		}
		const rawRole = hookData.data && hookData.data.eduRole;
		const groupName = rawRole === 'teacher' ? TEACHER_GROUP : STUDENT_GROUP;

		const exists = await groups.exists(groupName);
		if (exists) {
			await groups.join([groupName], uid);
			await user.setUserField(uid, 'groupTitle', JSON.stringify([groupName]));
		}
	} catch (err) {
		console.error('[edu-forum] Failed to assign role on user create:', err);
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

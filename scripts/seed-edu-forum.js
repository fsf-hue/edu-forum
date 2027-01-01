'use strict';

const path = require('path');
const nconf = require('nconf');

nconf.argv().env({ separator: '__' });
nconf.file({ file: path.join(__dirname, '../config.json') });
nconf.defaults({
	base_dir: path.join(__dirname, '..'),
	themes_path: path.join(__dirname, '../node_modules'),
	upload_path: path.join(__dirname, '../public/uploads'),
	views_dir: path.join(__dirname, '../build/public/templates'),
});

const db = require('../src/database');
const meta = require('../src/meta');
const groups = require('../src/groups');
const categories = require('../src/categories');
const user = require('../src/user');
const topics = require('../src/topics');
const privileges = require('../src/privileges');
const plugins = require('../src/plugins');

async function ensureGroup(name, opts) {
	const exists = await groups.exists(name);
	if (!exists) {
		await groups.create({
			name,
			description: opts.description,
			userTitle: opts.userTitle,
			userTitleEnabled: 1,
			labelColor: opts.labelColor,
			textColor: opts.textColor,
			icon: opts.icon,
			private: 0,
			disableJoinRequests: 0,
			hidden: 0,
		});
		console.log(`Created group: ${name}`);
	} else {
		await groups.update(name, {
			description: opts.description,
			userTitle: opts.userTitle,
			userTitleEnabled: 1,
			labelColor: opts.labelColor,
			textColor: opts.textColor,
			icon: opts.icon,
		});
		console.log(`Updated group: ${name}`);
	}
}

async function main() {
	await db.init();
	await meta.configs.init();

	// 1. Site-wide Persian RTL, uploads, and registration config
	await meta.configs.setMultiple({
		title: 'انجمن علمی دانش‌آموزان و اساتید',
		'title:short': 'انجمن علمی',
		description: 'محیط پرسش و پاسخ، تبادل نظر و حل تمرین برای دانش‌آموزان و اساتید',
		defaultLang: 'fa-IR',
		allowFileUploads: 1,
		maximumFileSize: 10240,
		maximumImageSize: 5120,
		allowedFileExtensions: 'png,jpg,jpeg,gif,webp,pdf,doc,docx,zip',
		registrationType: 'disabled',
		allowRegistration: 0,
		privateUploads: 1,
		privateUploadsExtensions: '',
		showSiteTitle: 1,
		'theme:type': 'harmony',
		initialPostDelay: 0,
		postDelay: 3,
		newbiePostDelay: 0,
		newbieReputationThreshold: 0,
		requireEmailConfirmation: 0,
		sendValidationEmail: 0,
		autoDetectLang: 0,
		disableChat: 1,
		homePageRoute: 'recent',
		allowUserHomePage: 0,
	});
	console.log('Updated site config (fa-IR RTL, uploads, registration).');

	// 2. Activate custom edu-forum plugin
	const isActive = await db.isSortedSetMember('plugins:active', 'nodebb-plugin-edu-forum');
	if (!isActive) {
		await plugins.toggleActive('nodebb-plugin-edu-forum');
		console.log('Activated nodebb-plugin-edu-forum.');
	}

	// 3. Create Teachers and Students groups
	await ensureGroup('اساتید', {
		description: 'گروه اساتید، معلمان و مدرسان تاییدشده انجمن',
		userTitle: 'استاد تاییدشده',
		labelColor: '#059669',
		textColor: '#ffffff',
		icon: 'fa-chalkboard-user',
	});
	await ensureGroup('دانش‌آموزان', {
		description: 'گروه دانش‌آموزان و داوطلبان',
		userTitle: 'دانش‌آموز',
		labelColor: '#2563eb',
		textColor: '#ffffff',
		icon: 'fa-user-graduate',
	});

	// 4. Clean default English categories if untouched & create Persian academic categories
	const existingCids = await db.getSortedSetRange('categories:cid', 0, -1);
	const existingCats = await categories.getCategoriesData(existingCids);
	const hasPersianCat = existingCats.some(c => c && c.name === 'ریاضیات و حسابان');

	const categorySpecs = [
		{ name: 'اطلاعیه‌ها و راهنمای انجمن', description: 'قوانین، اطلاعیه‌ها و راهنمای استفاده از فرمول‌های ریاضی و امکانات انجمن', icon: 'fa-bullhorn', bgColor: '#475569', color: '#ffffff' },
		{ name: 'ریاضیات و حسابان', description: 'ریاضی پایه، حسابان، توابع، حد، مشتق و انتگرال', icon: 'fa-square-root-variable', bgColor: '#2563eb', color: '#ffffff' },
		{ name: 'هندسه و گسسته', description: 'هندسه تحلیلی، هندسه فضایی، نظریه اعداد و ریاضیات گسسته', icon: 'fa-shapes', bgColor: '#4f46e5', color: '#ffffff' },
		{ name: 'آمار و احتمال', description: 'آمار توصیفی، ترکیبیات و احتمال', icon: 'fa-chart-column', bgColor: '#0284c7', color: '#ffffff' },
		{ name: 'فیزیک و مکانیک', description: 'فیزیک دهم، یازدهم، دوازدهم، مکانیک، الکتریسیته و مغناطیس', icon: 'fa-atom', bgColor: '#7c3aed', color: '#ffffff' },
		{ name: 'شیمی و آزمایشگاه', description: 'شیمی آلی، معدنی، استوکیومتری، ترمودینامیک و سینتیک', icon: 'fa-flask', bgColor: '#059669', color: '#ffffff' },
		{ name: 'زیست‌شناسی', description: 'زیست‌شناسی دهم، یازدهم، دوازدهم، ژنتیک و فیزیولوژی', icon: 'fa-dna', bgColor: '#16a34a', color: '#ffffff' },
		{ name: 'زمین‌شناسی', description: 'مباحث زمین‌شناسی و علوم زمین رشته تجربی', icon: 'fa-mountain', bgColor: '#65a30d', color: '#ffffff' },
		{ name: 'ادبیات، عربی و زبان', description: 'دروس عمومی: ادبیات فارسی، عربی، دینی و زبان انگلیسی', icon: 'fa-book-open', bgColor: '#d97706', color: '#ffffff' },
		{ name: 'مشاوره تحصیلی و برنامه‌ریزی', description: 'روش‌های مطالعه، برنامه‌ریزی درسی، کنکور و انتخاب رشته', icon: 'fa-compass', bgColor: '#db2777', color: '#ffffff' },
	];

	const createdCids = {};
	for (const c of existingCats) {
		if (c && c.cid && ['Announcements', 'General Discussion', 'Comments & Feedback', 'Blogs'].includes(c.name)) {
			await categories.purge(c.cid, 1);
		} else if (c && c.cid) {
			createdCids[c.name] = c.cid;
		}
	}

	for (let i = 0; i < categorySpecs.length; i += 1) {
		const spec = categorySpecs[i];
		if (!createdCids[spec.name]) {
			const cat = await categories.create({
				...spec,
				order: i + 1,
			});
			createdCids[spec.name] = cat.cid;
			console.log(`Created category [${cat.cid}]: ${spec.name}`);
		}
	}

	for (const cid of Object.values(createdCids)) {
		await privileges.categories.rescind(['find', 'read', 'topics:read', 'topics:create', 'topics:reply'], cid, 'guests');
		await privileges.categories.rescind(['upload:post:file'], cid, 'registered-users');
		await privileges.categories.give(
			['find', 'read', 'topics:read', 'topics:create', 'topics:reply', 'upload:post:image'],
			cid,
			'registered-users'
		);
		await privileges.categories.give(
			['upload:post:file', 'upload:post:image'],
			cid,
			'اساتید'
		);
	}

	// 5. Create demo Teacher and Student accounts if they don't exist
	let teacherUid = await user.getUidByUsername('ostad_rezaei');
	if (!teacherUid) {
		teacherUid = await user.create({
			username: 'ostad_rezaei',
			email: 'rezaei@eduforum.local',
			password: 'Teacher@12345',
			fullname: 'استاد محمد رضایی',
		});
		await groups.join(['اساتید'], teacherUid);
		await user.setUserField(teacherUid, 'groupTitle', JSON.stringify(['اساتید']));
		await user.setUserField(teacherUid, 'aboutme', 'مدرس ریاضیات و حسابان — دبیرستان و کنکور');
		console.log('Created demo teacher: ostad_rezaei (uid ' + teacherUid + ')');
	}

	let studentUid = await user.getUidByUsername('ali_student');
	if (!studentUid) {
		studentUid = await user.create({
			username: 'ali_student',
			email: 'ali@eduforum.local',
			password: 'Student@12345',
			fullname: 'علی محمدی',
		});
		await groups.join(['دانش‌آموزان'], studentUid);
		await user.setUserField(studentUid, 'groupTitle', JSON.stringify(['دانش‌آموزان']));
		await user.setUserField(studentUid, 'aboutme', 'دانش‌آموز پایه دوازدهم ریاضی');
		console.log('Created demo student: ali_student (uid ' + studentUid + ')');
	}

	// 6. Create sample topics if math category has 0 topics
	const mathCid = createdCids['ریاضیات و حسابان'];
	const guideCid = createdCids['اطلاعیه‌ها و راهنمای انجمن'];

	if (guideCid) {
		const guideTopics = await categories.getTopicIds({ cid: guideCid, start: 0, stop: 5 });
		if (!guideTopics.length) {
			await topics.post({
				uid: 1,
				cid: guideCid,
				title: 'خوش آمدید! راهنمای استفاده از انجمن و نوشتن فرمول ریاضی',
				content: [
					'سلام به همه دانش‌آموزان و اساتید گرامی!',
					'',
					'در این انجمن می‌توانید سوالات درسی خود را بپرسید، فایل و تصویر آپلود کنید و از پاسخ اساتید بهره‌مند شوید.',
					'',
					'### نوشتن فرمول‌های ریاضی (LaTeX)',
					'- برای فرمول داخل خط از تک‌دلار استفاده کنید: `$E = mc^2$`',
					'- برای فرمول مجزا از جفت‌دلار استفاده کنید:',
					'$$\\lim_{x \\to 0} \\frac{\\sin x}{x} = 1$$',
					'',
					'### تایید پاسخ برتر',
					'پس از دریافت پاسخ، نویسنده سوال یا اساتید می‌توانند بهترین پاسخ را با دکمه **تایید به عنوان پاسخ برتر** مشخص کنند.',
				].join('\n'),
			});
			console.log('Created welcome guide topic.');
		}
	}

	if (mathCid) {
		const mathTopics = await categories.getTopicIds({ cid: mathCid, start: 0, stop: 5 });
		if (!mathTopics.length) {
			const posted = await topics.post({
				uid: studentUid,
				cid: mathCid,
				title: 'روش محاسبه انتگرال معین $\\int_0^1 x^2 e^x \\, dx$ چیست؟',
				content: [
					'سلام استاد، من در حل این انتگرال با روش جزبه‌جز به مشکل خوردم:',
					'',
					'$$I = \\int_0^1 x^2 e^x \\, dx$$',
					'',
					'ممنون می‌شم مراحل حل رو توضیح بدید.',
				].join('\n'),
			});

			const reply = await topics.reply({
				uid: teacherUid,
				tid: posted.topicData.tid,
				content: [
					'سلام علی جان! برای این انتگرال دو بار از روش **انتگرال‌گیری جزبه‌جز** استفاده می‌کنیم:',
					'',
					'1. در مرحله اول $u = x^2$ و $dv = e^x \\, dx$ می‌گیریم:',
					'$$\\int x^2 e^x \\, dx = x^2 e^x - 2\\int x e^x \\, dx$$',
					'2. در مرحله دوم برای $\\int x e^x \\, dx$ دوباره جزبه‌جز می‌زنیم که حاصل می‌شود $(x - 1)e^x$.',
					'3. در نهایت با جایگذاری کران‌های $0$ تا $1$:',
					'$$I = \\Big[ (x^2 - 2x + 2)e^x \\Big]_0^1 = e - 2$$',
					'',
					'اگر سوالی در مرحله دوم هست بپرس.',
				].join('\n'),
			});

			await db.setObjectField(`topic:${posted.topicData.tid}`, 'acceptedPid', String(reply.pid));
			console.log('Created sample math Q&A topic with teacher accepted answer.');
		}
	}

	console.log('Seed completed successfully!');
	process.exit(0);
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});

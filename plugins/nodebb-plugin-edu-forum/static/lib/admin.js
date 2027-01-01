'use strict';

define('admin/plugins/edu-forum', ['alerts', 'api'], function (alerts, api) {
	const ACP = {};

	ACP.init = function () {
		$('#edu-create-user-form').on('submit', function (e) {
			e.preventDefault();
			const form = $(this);
			const data = {
				username: form.find('[name="username"]').val(),
				fullname: form.find('[name="fullname"]').val(),
				password: form.find('[name="password"]').val(),
				role: form.find('[name="role"]').val(),
			};

			api.post('/admin/edu-forum/users', data)
				.then((res) => {
					alerts.success(`حساب کاربری ${res.username} با موفقیت ایجاد شد.`);
					window.location.reload();
				})
				.catch((err) => {
					alerts.error(err.message || 'خطا در ایجاد کاربر');
				});
		});

		$('.edu-user-action').on('click', function () {
			const btn = $(this);
			const uid = btn.data('uid');
			const action = btn.data('action');

			api.post('/admin/edu-forum/users/action', { uid, action })
				.then(() => {
					alerts.success('عملیات با موفقیت انجام شد.');
					window.location.reload();
				})
				.catch((err) => {
					alerts.error(err.message || 'خطا در انجام عملیات');
				});
		});
	};

	return ACP;
});

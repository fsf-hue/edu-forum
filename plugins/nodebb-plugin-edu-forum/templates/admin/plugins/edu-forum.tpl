<div class="acp-page-container" dir="rtl">
	<div class="row mb-4">
		<div class="col-12">
			<div class="card shadow-sm">
				<div class="card-header bg-primary text-white">
					<h5 class="mb-0"><i class="fa fa-user-plus me-2"></i> ایجاد حساب کاربری جدید (دانش‌آموز / استاد)</h5>
				</div>
				<div class="card-body">
					<p class="text-muted small">ثبت‌نام عمومی در انجمن غیرفعال است. فقط مدیر می‌تواند حساب بسازد و نام کاربری و رمز عبور را در اختیار دانش‌آموز یا استاد قرار دهد.</p>
					<form id="edu-create-user-form" class="row g-3">
						<div class="col-md-2">
							<label class="form-label">نام کاربری (انگلیسی)</label>
							<input type="text" class="form-control" name="username" placeholder="مثلاً s_ahmadi" required />
						</div>
						<div class="col-md-3">
							<label class="form-label">نام و نام خانوادگی</label>
							<input type="text" class="form-control" name="fullname" placeholder="مثلاً سارا احمدی" required />
						</div>
						<div class="col-md-2">
							<label class="form-label">رمز عبور</label>
							<input type="text" class="form-control" name="password" placeholder="حداقل ۶ کاراکتر" required minlength="6" />
						</div>
						<div class="col-md-3">
							<label class="form-label">نقش کاربر</label>
							<select class="form-select" name="role">
								<option value="student">دانش‌آموز</option>
								<option value="teacher">استاد / مدرس</option>
							</select>
						</div>
						<div class="col-md-2 d-flex align-items-end">
							<button type="submit" class="btn btn-success w-100 text-nowrap">ایجاد کاربر</button>
						</div>
					</form>
				</div>
			</div>
		</div>
	</div>

	<div class="row">
		<div class="col-12">
			<div class="card shadow-sm">
				<div class="card-header">
					<h5 class="mb-0"><i class="fa fa-users me-2"></i> لیست کاربران و مدیریت دسترسی (بن / بی‌صدا / نقش)</h5>
				</div>
				<div class="card-body table-responsive">
					<table class="table table-hover align-middle">
						<thead>
							<tr>
								<th>شناسه</th>
								<th>نام کاربری</th>
								<th>نام کامل</th>
								<th>نقش</th>
								<th>پست‌ها</th>
								<th>وضعیت</th>
								<th>عملیات مدیریتی</th>
							</tr>
						</thead>
						<tbody>
							{{{ each users }}}
							<tr data-uid="{./uid}">
								<td>{./uid}</td>
								<td><code>{./username}</code></td>
								<td>{./fullname}</td>
								<td>
									<span class="badge bg-secondary">{./roleLabel}</span>
								</td>
								<td>{./postcount}</td>
								<td>
									{{{ if ./banned }}}
									<span class="badge bg-danger">مسدود (Ban)</span>
									{{{ else }}}
										{{{ if ./muted }}}
										<span class="badge bg-warning text-dark">بی‌صدا (Mute)</span>
										{{{ else }}}
										<span class="badge bg-success">فعال</span>
										{{{ end }}}
									{{{ end }}}
								</td>
								<td>
									{{{ if !./isAdmin }}}
									<div class="btn-group btn-group-sm" role="group">
										{{{ if ./banned }}}
										<button class="btn btn-outline-success edu-user-action" data-action="unban" data-uid="{./uid}">رفع مسدودی</button>
										{{{ else }}}
										<button class="btn btn-outline-danger edu-user-action" data-action="ban" data-uid="{./uid}">مسدود (Ban)</button>
										{{{ end }}}

										{{{ if ./muted }}}
										<button class="btn btn-outline-info edu-user-action" data-action="unmute" data-uid="{./uid}">رفع بی‌صدایی</button>
										{{{ else }}}
										<button class="btn btn-outline-warning edu-user-action" data-action="mute" data-uid="{./uid}">بی‌صدا (۷ روز)</button>
										{{{ end }}}

										<button class="btn btn-outline-primary edu-user-action" data-action="set-teacher" data-uid="{./uid}">تبدیل به استاد</button>
										<button class="btn btn-outline-secondary edu-user-action" data-action="set-student" data-uid="{./uid}">تبدیل به دانش‌آموز</button>
									</div>
									{{{ else }}}
									<span class="text-muted small">مدیر اصلی</span>
									{{{ end }}}
								</td>
							</tr>
							{{{ end }}}
						</tbody>
					</table>
				</div>
			</div>
		</div>
	</div>
</div>

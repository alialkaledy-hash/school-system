// 1. الساعة والتقويم الفعال
function updateClockAndDate() {
    const now = new Date();
    document.getElementById('liveClock').innerText = now.toLocaleTimeString('en-US', { hour12: true });
    const dateOptions = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    document.getElementById('liveDate').innerText = '📅 ' + now.toLocaleDateString('ar-IQ', dateOptions);
}
setInterval(updateClockAndDate, 1000);
updateClockAndDate();

// 2. الاتصال بقاعدة بيانات Supabase
let db = null;
const proto = 'https://';
const projRef = 'mjaqbngehvxmvldqjawu';
const SUPABASE_URL = proto + projRef + '.supabase.co';
const SUPABASE_KEY = 'sb_publishable_ImKWOviF5IoxIPhD1VLiMg_x14gcfIe';

(function loadSupabaseLib() {
    const s = document.createElement('script');
    s.src = proto + 'cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js';
    s.onload = function() {
        db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
        loadSchoolBranding();
    };
    document.head.appendChild(s);
})();

let currentRole = '';
let loggedTeacher = null;
let loggedStudent = null;

async function loadSchoolBranding() {
    if (!db) return;
    try {
        const { data } = await db.from('admin_settings').select('*').eq('id', 1).single();
        if (data) {
            if (data.school_name) document.getElementById('displaySchoolName').innerText = '🏫 ' + data.school_name;
            if (data.school_logo) {
                const img = document.getElementById('displaySchoolLogo');
                img.src = data.school_logo;
                img.style.display = 'block';
            }
        }
    } catch (err) { console.log(err); }
}

function showAlert(msg, isErr = false) {
    const box = document.getElementById('alertBox');
    box.style.display = 'block';
    box.style.background = isErr ? '#dc2626' : '#16a34a';
    box.style.color = '#ffffff';
    box.innerText = msg;
    setTimeout(() => { box.style.display = 'none'; }, 4000);
}

function switchView(viewId) {
    document.querySelectorAll('.container > .section').forEach(s => s.classList.remove('active'));
    document.getElementById('view-' + viewId).classList.add('active');
}

function switchAdminTab(tab) {
    document.querySelectorAll('#view-admin .section').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('#view-admin .tab-btn').forEach(b => b.classList.remove('active'));
    document.getElementById('asec-' + tab).classList.add('active');
    document.getElementById('atab-' + tab).classList.add('active');
    if (tab === 'science') loadSubjects();
    if (tab === 'settings') loadSettingsData();
}

function switchTeacherTab(tab) {
    document.querySelectorAll('#view-teacher .section').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('#view-teacher .tab-btn').forEach(b => b.classList.remove('active'));
    document.getElementById('tsec-' + tab).classList.add('active');
    document.getElementById('ttab-' + tab).classList.add('active');
}

function openLogin(role) {
    currentRole = role;
    const titles = { admin: '🏛️ دخول الإدارة المدرسية', teacher: '👨‍🏫 دخول بوابة الأساتذة', parent: '👨‍👩‍👦 دخول أولياء الأمور' };
    document.getElementById('loginTitle').innerText = titles[role];
    document.getElementById('loginUser').value = '';
    document.getElementById('loginPass').value = '';
    switchView('login');
}

async function handleLogin() {
    const u = document.getElementById('loginUser').value.trim();
    const p = document.getElementById('loginPass').value.trim();
    if (!u || !p) return showAlert('يرجى إدخال اسم المستخدم وكلمة المرور', true);

    if (currentRole === 'admin') {
        let validUser = 'admin';
        let validPass = '123456';
        if (db) {
            const { data } = await db.from('admin_settings').select('*').eq('id', 1).single();
            if (data) { validUser = data.admin_username; validPass = data.admin_password; }
        }
        if (u === validUser && p === validPass) {
            switchView('admin');
            showAlert('مرحباً بك في لوحة الإدارة');
        } else {
            showAlert('بيانات دخول الإدارة غير صحيحة!', true);
        }
    } else if (currentRole === 'teacher') {
        if (!db) return showAlert('جاري تحميل الاتصال، حاول بعد ثانية', true);
        const { data } = await db.from('teachers').select('*').eq('username', u).eq('password', p).single();
        if (data) {
            loggedTeacher = data;
            document.getElementById('teacherWelcome').innerText = '👨‍🏫 أ. ' + data.full_name;
            document.getElementById('teacherMeta').innerText = `المادة: ${data.assigned_subject || '-'} | المرحلة: ${data.assigned_stage || '-'} | شعبة (${data.assigned_section || 'أ'})`;
            switchView('teacher');
            loadTeacherStudents();
        } else {
            showAlert('يوزر أو باسورد الأستاذ غير صحيح!', true);
        }
    } else if (currentRole === 'parent') {
        if (!db) return showAlert('جاري تحميل الاتصال، حاول بعد ثانية', true);
        const { data } = await db.from('students').select('*').eq('parent_username', u).eq('parent_password', p).single();
        if (data) {
            loggedStudent = data;
            switchView('parent');
            loadParentView();
        } else {
            showAlert('يوزر أو باسورد ولي الأمر غير صحيح!', true);
        }
    }
}

async function uploadDoc(fileInputId) {
    if (!db) return null;
    const fileInput = document.getElementById(fileInputId);
    if (!fileInput || !fileInput.files || fileInput.files.length === 0) return null;
    try {
        const file = fileInput.files[0];
        const fileName = Date.now() + '_' + Math.random().toString(36).substring(2, 8) + '.' + file.name.split('.').pop();
        const { error } = await db.storage.from('school-docs').upload(fileName, file);
        if (error) return null;
        const { data } = db.storage.from('school-docs').getPublicUrl(fileName);
        return data.publicUrl;
    } catch (e) { return null; }
}

// --- 1. حفظ الطالب ---
async function saveStudent() {
    if (!db) return showAlert('جاري الاتصال، اضغط مرة أخرى', true);
    const full_name = document.getElementById('stName').value.trim();
    if (!full_name) return showAlert('يرجى كتابة اسم الطالب أولاً!', true);
    
    const btn = document.getElementById('btnSaveStudent');
    btn.disabled = true; btn.innerText = 'جاري الحفظ... ⏳';

    const student_photo = await uploadDoc('fileStPhoto');
    const student_id_photo = await uploadDoc('fileStId');
    const father_id_photo = await uploadDoc('fileFatherId');
    const other_docs_photo = await uploadDoc('fileOtherDoc');

    const { error } = await db.from('students').insert([{
        full_name,
        stage_name: document.getElementById('stStage').value.trim(),
        section_name: document.getElementById('stSection').value,
        gender: document.getElementById('stGender').value,
        age: parseInt(document.getElementById('stAge').value) || null,
        health_status: document.getElementById('stHealth').value,
        family_status: document.getElementById('stFamily').value,
        economic_level: document.getElementById('stEcon').value,
        parents_job: document.getElementById('stJob').value,
        parent_phone: document.getElementById('stPhone').value.trim(),
        address: document.getElementById('stAddress').value.trim(),
        parent_username: document.getElementById('stParentUser').value.trim() || null,
        parent_password: document.getElementById('stParentPass').value.trim() || null,
        student_photo, student_id_photo, father_id_photo, other_docs_photo
    }]);

    btn.disabled = false; btn.innerText = 'حفظ والانتقال للقيد التالي ⏭️';
    if (error) return showAlert('خطأ: ' + error.message, true);
    
    ['stName', 'stAge', 'stPhone', 'stAddress', 'stParentUser', 'stParentPass', 'fileStPhoto', 'fileStId', 'fileFatherId', 'fileOtherDoc'].forEach(id => document.getElementById(id).value = '');
    document.getElementById('stName').focus();
    showAlert('✅ تم حفظ الطالب وتوزيعه على الشعبة بنجاح! جاهز للقيد التالي');
}

// --- البحث الشامل عن الطالب ---
async function searchStudents() {
    if (!db) return;
    const q = document.getElementById('searchStudentInput').value.trim();
    const resDiv = document.getElementById('searchStudentResult');
    if (!q) { resDiv.innerHTML = ''; return; }
    const { data } = await db.from('students').select('*').ilike('full_name', `%${q}%`);
    if (!data || data.length === 0) { resDiv.innerHTML = '<p style="color:#64748b;">لا توجد نتائج مطابقة.</p>'; return; }
    
    resDiv.innerHTML = data.map(s => `
        <div style="background:#fff; border:1px solid #cbd5e1; padding:10px; border-radius:8px; margin-top:8px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
            <div>
                <strong>👤 ${s.full_name}</strong> — (${s.stage_name || '-'} / شعبة ${s.section_name || 'أ'})
            </div>
            <button type="button" class="btn-sm" style="background:#2563eb;" onclick="openFullStudentProfile(${s.id})">عرض الملف الشامل (المعلومات + الدرجات + الغياب) 📑</button>
        </div>
    `).join('');
}

// --- فتح الملف التعريفي والأكاديمي الشامل للطالب ---
async function openFullStudentProfile(studentId) {
    if (!db) return;
    switchAdminTab('students');
    const box = document.getElementById('fullStudentProfileBox');
    box.style.display = 'block';

    // 1. جلب معلومات الطالب وصوره
    const { data: s } = await db.from('students').select('*').eq('id', studentId).single();
    if (!s) return;

    document.getElementById('profileTopInfo').innerHTML = `
        <div style="display:flex; gap:15px; align-items:flex-start; flex-wrap:wrap;">
            <div>
                ${s.student_photo ? `<img src="${s.student_photo}" class="student-avatar" alt="صورة الطالب">` : `<div class="student-avatar" style="display:flex; align-items:center; justify-content:center; background:#f1f5f9; color:#64748b; font-size:14px;">بدون صورة</div>`}
            </div>
            <div style="flex:1; min-width:250px;">
                <div class="table-wrap" style="margin-top:0;">
                    <table>
                        <tr><th>الاسم الثلاثي واللقب</th><td><b>${s.full_name}</b></td><th>المرحلة والشعبة</th><td>${s.stage_name || '-'} / شعبة (${s.section_name || 'أ'})</td></tr>
                        <tr><th>الجنس والعمر</th><td>${s.gender || '-'} / ${s.age || '-'} سنة</td><th>الحالة البدنية</th><td>${s.health_status || '-'}</td></tr>
                        <tr><th>حالة الأهل الاجتماعية</th><td>${s.family_status || '-'}</td><th>المستوى الاقتصادي</th><td>${s.economic_level || '-'}</td></tr>
                        <tr><th>عمل الأبوين</th><td>${s.parents_job || '-'}</td><th>هاتف ولي الأمر</th><td>${s.parent_phone || '-'}</td></tr>
                        <tr><th>عنوان السكن</th><td>${s.address || '-'}</td><th>حساب ولي الأمر</th><td>يوزر: <b>${s.parent_username || '-'}</b> | باسورد: <b>${s.parent_password || '-'}</b></td></tr>
                    </table>
                </div>
            </div>
        </div>
        <div style="display:flex; gap:10px; margin-top:10px; flex-wrap:wrap; align-items:center;">
            <span style="font-size:14px; font-weight:bold; color:#475569;">المستمسكات الثبوتية:</span>
            ${s.student_id_photo ? `<a href="${s.student_id_photo}" target="_blank"><img src="${s.student_id_photo}" class="doc-thumb" title="هوية الطالب"></a>` : ''}
            ${s.father_id_photo ? `<a href="${s.father_id_photo}" target="_blank"><img src="${s.father_id_photo}" class="doc-thumb" title="هوية الأب"></a>` : ''}
            ${s.other_docs_photo ? `<a href="${s.other_docs_photo}" target="_blank"><img src="${s.other_docs_photo}" class="doc-thumb" title="مستمسكات أخرى"></a>` : ''}
        </div>
    `;

    // 2. جلب المواد والدرجات
    const { data: subjects } = await db.from('subjects').select('*').eq('stage_name', s.stage_name || '');
    const { data: grades } = await db.from('grades_summary').select('*').eq('student_id', studentId).eq('is_exported', true);
    const subList = (subjects && subjects.length > 0) ? subjects.map(sub => sub.subject_name) : [...new Set((grades || []).map(g => g.subject_name))];

    let grandTotal = 0, gradedSubjects = 0, failedCount = 0;
    const rowsHtml = subList.map(sub => {
        const g = (grades || []).find(item => item.subject_name === sub) || {};
        const m1_1 = g.m1_t1 || 0, m2_1 = g.m2_t1 || 0;
        const t1 = g.t1_avg || ((m1_1 + m2_1) / 2).toFixed(1);
        const mid = g.mid_year || 0;
        const m1_2 = g.m1_t2 || 0, m2_2 = g.m2_t2 || 0;
        const t2 = g.t2_avg || ((m1_2 + m2_2) / 2).toFixed(1);
        const effort = g.annual_effort || ((parseFloat(t1) + parseFloat(mid) + parseFloat(t2)) / 3).toFixed(1);
        const finExam = g.final_exam || 0;
        const finGrade = g.final_grade || (finExam > 0 ? Math.round((parseFloat(effort) + parseFloat(finExam)) / 2) : 0);

        if (g.id) {
            const scoreToCount = finGrade > 0 ? parseFloat(finGrade) : parseFloat(effort);
            grandTotal += scoreToCount; gradedSubjects++;
            if (scoreToCount < 50) failedCount++;
        }

        return `<tr>
            <td style="font-weight:bold; background:#f8fafc;">${sub}</td>
            <td>${g.id ? m1_1 : '-'}</td><td>${g.id ? m2_1 : '-'}</td><td><b>${g.id ? t1 : '-'}</b></td>
            <td>${g.id ? mid : '-'}</td>
            <td>${g.id ? m1_2 : '-'}</td><td>${g.id ? m2_2 : '-'}</td><td><b>${g.id ? t2 : '-'}</b></td>
            <td style="background:#e0f2fe; font-weight:bold; color:#0369a1;">${g.id ? effort : '-'}</td>
            <td>${g.id && finExam > 0 ? finExam : '-'}</td>
            <td style="background:#dcfce7; font-weight:bold; color:#15803d;">${g.id && finGrade > 0 ? finGrade : '-'}</td>
        </tr>`;
    }).join('');

    document.getElementById('profileGradesBody').innerHTML = rowsHtml || '<tr><td colspan="11">لا توجد مواد أو درجات معتمدة مسجلة بعد</td></tr>';

    const finalAvg = gradedSubjects > 0 ? (grandTotal / gradedSubjects).toFixed(2) : 0;
    const statusText = gradedSubjects === 0 ? 'بانتظار الدرجات' : (failedCount === 0 ? 'ناجح ✅' : (failedCount <= 2 ? `مكمل بـ (${failedCount}) ⚠️` : 'راسب ❌'));
    document.getElementById('profileGradesSummary').innerHTML = `
        <span>المجموع الكلي: <b>${grandTotal.toFixed(1)}</b></span>
        <span>المعدل العام: <b>${finalAvg}%</b></span>
        <span>النتيجة: <b>${statusText}</b></span>
    `;

    // 3. جلب محصلة الحضور والغياب وتواريخ الغياب
    const { data: attList } = await db.from('attendance').select('*').eq('student_id', studentId).order('att_date', { ascending: false });
    const records = attList || [];
    const presentCount = records.filter(a => a.status === 'حاضر').length;
    const absentRecords = records.filter(a => a.status === 'غائب');

    document.getElementById('profileAttSummary').innerHTML = `
        <span class="badge-present">✅ إجمالي أيام الحضور: ${presentCount}</span>
        <span class="badge-absent">❌ إجمالي أيام الغياب: ${absentRecords.length}</span>
    `;

    document.getElementById('profileAbsentDatesBody').innerHTML = absentRecords.map((a, idx) => `
        <tr><td>${idx + 1}</td><td style="color:#dc2626; font-weight:bold;">${a.att_date}</td><td>${a.subject_name || '-'}</td><td>${a.teacher_name || '-'}</td><td>${a.status}</td></tr>
    `).join('') || '<tr><td colspan="5" style="color:#16a34a;">سجل نظيف — لا توجد أيام غياب مسجلة لهذا الطالب</td></tr>';

    box.scrollIntoView({ behavior: 'smooth' });
}

// --- 2. حفظ الملاك ---
async function saveTeacher() {
    if (!db) return;
    const full_name = document.getElementById('tcName').value.trim();
    if (!full_name) return showAlert('يرجى كتابة اسم الأستاذ', true);
    
    const btn = document.getElementById('btnSaveTeacher');
    btn.disabled = true; btn.innerText = 'جاري الحفظ... ⏳';

    const teacher_photo = await uploadDoc('fileTcPhoto');
    const national_id_photo = await uploadDoc('fileTcNatId');
    const job_id_photo = await uploadDoc('fileTcJobId');
    const other_docs_photo = await uploadDoc('fileTcOther');

    const { error } = await db.from('teachers').insert([{
        full_name,
        specialization: document.getElementById('tcSpec').value.trim(),
        degree: document.getElementById('tcDegree').value,
        assigned_stage: document.getElementById('tcStage').value.trim(),
        assigned_section: document.getElementById('tcSection').value,
        assigned_subject: document.getElementById('tcSubject').value.trim(),
        weekly_lessons: parseInt(document.getElementById('tcLessons').value) || 0,
        marital_status: document.getElementById('tcMarital').value,
        address: document.getElementById('tcAddress').value.trim(),
        username: document.getElementById('tcUser').value.trim() || null,
        password: document.getElementById('tcPass').value.trim() || null,
        teacher_photo, national_id_photo, job_id_photo, other_docs_photo
    }]);

    btn.disabled = false; btn.innerText = 'حفظ والانتقال للقيد التالي ⏭️';
    if (error) return showAlert('خطأ: ' + error.message, true);
    
    ['tcName', 'tcSpec', 'tcStage', 'tcSubject', 'tcLessons', 'tcAddress', 'tcUser', 'tcPass', 'fileTcPhoto', 'fileTcNatId', 'fileTcJobId', 'fileTcOther'].forEach(id => document.getElementById(id).value = '');
    document.getElementById('tcName').focus();
    showAlert('✅ تم حفظ قيد الأستاذ بنجاح! جاهز للقيد التالي');
}

// --- 3. الشعبة العلمية ---
async function saveSubject() {
    if (!db) return;
    const subject_name = document.getElementById('subName').value.trim();
    if (!subject_name) return showAlert('يرجى كتابة اسم المادة', true);
    const { error } = await db.from('subjects').insert([{
        subject_name,
        stage_name: document.getElementById('subStage').value.trim(),
        teacher_name: document.getElementById('subTeacher').value.trim()
    }]);
    if (error) return showAlert('خطأ: ' + error.message, true);
    
    ['subName', 'subStage', 'subTeacher'].forEach(id => document.getElementById(id).value = '');
    document.getElementById('subName').focus();
    showAlert('✅ تمت إضافة المادة بنجاح!');
    loadSubjects();
}

async function loadSubjects() {
    if (!db) return;
    const { data } = await db.from('subjects').select('*').order('id', { ascending: false });
    if (!data) return;
    document.getElementById('subjectsList').innerHTML = `<table><thead><tr><th>المادة</th><th>المرحلة</th><th>المدرس</th></tr></thead><tbody>` +
        data.map(s => `<tr><td>${s.subject_name}</td><td>${s.stage_name || '-'}</td><td>${s.teacher_name || '-'}</td></tr>`).join('') + `</tbody></table>`;
}

// --- 4. السجل النهائي للشعبة بنظام إكسل ---
async function renderSectionExcelGrid() {
    if (!db) return;
    const stage = document.getElementById('gridStageInput').value.trim();
    const section = document.getElementById('gridSectionSelect').value;
    if (!stage) return showAlert('يرجى كتابة اسم المرحلة لعرض سجل النتائج', true);

    const { data: students } = await db.from('students').select('*').eq('stage_name', stage).eq('section_name', section).order('full_name');
    const { data: subjects } = await db.from('subjects').select('*').eq('stage_name', stage);
    const { data: grades } = await db.from('grades_summary').select('*').eq('stage_name', stage).eq('section_name', section).eq('is_exported', true);

    const container = document.getElementById('excelGridContainer');
    if (!students || students.length === 0) {
        container.innerHTML = `<p style="padding:15px; text-align:center; color:#64748b;">لا يوجد طلاب مسجلون في (${stage} - شعبة ${section}) حالياً.</p>`;
        return;
    }

    const subList = (subjects && subjects.length > 0) ? subjects.map(s => s.subject_name) : ['اللغة العربية', 'الرياضيات', 'العلوم', 'اللغة الإنجليزية'];

    let html = `<table><thead><tr><th>ت</th><th>اسم الطالب (اضغط لفتح ملفه الشامل)</th>`;
    subList.forEach(sub => { html += `<th>${sub}</th>`; });
    html += `<th>المجموع</th><th>المعدل</th></tr></thead><tbody>`;

    students.forEach((st, idx) => {
        let total = 0, count = 0;
        html += `<tr><td>${idx + 1}</td><td><span class="student-link" onclick="openFullStudentProfile(${st.id})">${st.full_name}</span></td>`;
        
        subList.forEach(sub => {
            const rec = (grades || []).find(g => g.student_id === st.id && g.subject_name === sub);
            const val = rec ? (rec.final_grade > 0 ? rec.final_grade : rec.annual_effort) : '-';
            if (rec && val !== '-') { total += parseFloat(val); count++; }
            html += `<td class="excel-cell">${val}</td>`;
        });

        const avg = count > 0 ? (total / count).toFixed(1) : '-';
        html += `<td><b>${total > 0 ? total : '-'}</b></td><td style="background:#eff6ff; font-weight:bold; color:#1d4ed8;">${avg}</td></tr>`;
    });

    html += `</tbody></table>`;
    container.innerHTML = html;
}

// --- 5. لوحة الضبط ---
async function loadSettingsData() {
    if (!db) return;
    const { data: adm } = await db.from('admin_settings').select('*').eq('id', 1).single();
    if (adm) {
        document.getElementById('setSchoolName').value = adm.school_name || '';
        document.getElementById('setAdminUser').value = adm.admin_username || 'admin';
        document.getElementById('setAdminPass').value = adm.admin_password || '123456';
    }
    const { data: teachers } = await db.from('teachers').select('*');
    document.getElementById('setSelectTeacher').innerHTML = (teachers || []).map(t => `<option value="${t.id}">${t.full_name} (${t.username || 'بدون يوزر'})</option>`).join('');
    
    const { data: students } = await db.from('students').select('*');
    document.getElementById('setSelectStudent').innerHTML = (students || []).map(s => `<option value="${s.id}">${s.full_name} (${s.parent_username || 'بدون يوزر'})</option>`).join('');
}

async function saveAdminSettings() {
    if (!db) return;
    const school_name = document.getElementById('setSchoolName').value.trim();
    const admin_username = document.getElementById('setAdminUser').value.trim();
    const admin_password = document.getElementById('setAdminPass').value.trim();
    const logoUrl = await uploadDoc('fileSchoolLogo');

    const updateData = { school_name, admin_username, admin_password };
    if (logoUrl) updateData.school_logo = logoUrl;

    const { error } = await db.from('admin_settings').update(updateData).eq('id', 1);
    if (error) return showAlert('خطأ: ' + error.message, true);
    showAlert('تم حفظ الإعدادات بنجاح ✅');
    loadSchoolBranding();
}

async function updateTeacherCredentials() {
    if (!db) return;
    const id = document.getElementById('setSelectTeacher').value;
    const username = document.getElementById('setTcNewUser').value.trim();
    const password = document.getElementById('setTcNewPass').value.trim();
    if (!id || !username || !password) return showAlert('يرجى إكمال الحقول', true);
    await db.from('teachers').update({ username, password }).eq('id', id);
    showAlert('تم تحديث حساب الأستاذ ✅');
    loadSettingsData();
}

async function updateParentCredentials() {
    if (!db) return;
    const id = document.getElementById('setSelectStudent').value;
    const parent_username = document.getElementById('setStNewUser').value.trim();
    const parent_password = document.getElementById('setStNewPass').value.trim();
    if (!id || !parent_username || !parent_password) return showAlert('يرجى إكمال الحقول', true);
    await db.from('students').update({ parent_username, parent_password }).eq('id', id);
    showAlert('تم تحديث حساب ولي الأمر ✅');
    loadSettingsData();
}

// --- بوابة الأستاذ ---
async function loadTeacherStudents() {
    if (!db) return;
    let query = db.from('students').select('*');
    if (loggedTeacher.assigned_stage) query = query.eq('stage_name', loggedTeacher.assigned_stage);
    if (loggedTeacher.assigned_section) query = query.eq('section_name', loggedTeacher.assigned_section);
    const { data } = await query;
    const students = data || [];

    document.getElementById('tSelectStudent').innerHTML = students.map(s => `<option value="${s.id}" data-name="${s.full_name}">${s.full_name}</option>`).join('');
    document.getElementById('teacherAttList').innerHTML = students.map(s => `
        <div style="display:flex; justify-content:space-between; align-items:center; padding:8px; border-bottom:1px solid #e2e8f0;">
            <span>${s.full_name}</span>
            <div>
                <button type="button" onclick="markAtt(${s.id}, '${s.full_name}', 'حاضر')" class="btn-sm" style="background:#16a34a;">حاضر</button>
                <button type="button" onclick="markAtt(${s.id}, '${s.full_name}', 'غائب')" class="btn-sm" style="background:#dc2626;">غائب</button>
            </div>
        </div>
    `).join('') || '<p>لا يوجد طلاب مسجلون في هذه المرحلة والشعبة حالياً.</p>';
}

async function markAtt(student_id, student_name, status) {
    if (!db) return;
    await db.from('attendance').insert([{
        student_id, student_name,
        stage_name: loggedTeacher.assigned_stage,
        section_name: loggedTeacher.assigned_section || 'أ',
        subject_name: loggedTeacher.assigned_subject,
        teacher_name: loggedTeacher.full_name,
        status
    }]);
    showAlert(`تم تسجيل (${status}) للطالب ${student_name}`);
}

async function saveTeacherDraftGrade() {
    if (!db) return;
    const sel = document.getElementById('tSelectStudent');
    if (!sel.value) return showAlert('اختر طالباً أولاً', true);
    
    const student_id = sel.value;
    const student_name = sel.options[sel.selectedIndex].dataset.name;
    const m1_t1 = parseFloat(document.getElementById('gM1T1').value) || 0;
    const m2_t1 = parseFloat(document.getElementById('gM2T1').value) || 0;
    const t1_avg = parseFloat(((m1_t1 + m2_t1) / 2).toFixed(1));
    const mid_year = parseFloat(document.getElementById('gMid').value) || 0;
    const m1_t2 = parseFloat(document.getElementById('gM1T2').value) || 0;
    const m2_t2 = parseFloat(document.getElementById('gM2T2').value) || 0;
    const t2_avg = parseFloat(((m1_t2 + m2_t2) / 2).toFixed(1));
    
    const annual_effort = parseFloat(((t1_avg + mid_year + t2_avg) / 3).toFixed(1));
    const final_exam = parseFloat(document.getElementById('gFinal').value) || 0;
    const final_grade = final_exam > 0 ? Math.round((annual_effort + final_exam) / 2) : 0;

    const { error } = await db.from('grades_summary').insert([{
        student_id, student_name,
        stage_name: loggedTeacher.assigned_stage,
        section_name: loggedTeacher.assigned_section || 'أ',
        subject_name: loggedTeacher.assigned_subject,
        teacher_name: loggedTeacher.full_name,
        m1_t1, m2_t1, t1_avg, mid_year, m1_t2, m2_t2, t2_avg,
        annual_effort, final_exam, final_grade,
        is_exported: false
    }]);

    if (error) return showAlert('خطأ: ' + error.message, true);
    
    ['gM1T1', 'gM2T1', 'gMid', 'gM1T2', 'gM2T2', 'gFinal'].forEach(id => document.getElementById(id).value = 0);
    if (sel.selectedIndex + 1 < sel.options.length) sel.selectedIndex += 1;
    showAlert('✅ تم حفظ درجات الطالب والانتقال للطالب التالي تلقائياً!');
}

async function exportGradesToMaster() {
    if (!db) return;
    const btn = document.getElementById('btnExportGrades');
    btn.disabled = true;
    btn.innerText = 'جاري التصدير... ⏳';

    const { error } = await db.from('grades_summary')
        .update({ is_exported: true })
        .eq('teacher_name', loggedTeacher.full_name)
        .eq('is_exported', false);

    btn.disabled = false;
    btn.innerText = 'تصدير الدرجات إلى السجل النهائي للنتائج 🚀';

    if (error) return showAlert('حدث خطأ أثناء التصدير: ' + error.message, true);
    showAlert('✅ تم تصدير جميع الدرجات بنجاح إلى السجل النهائي للنتائج! 🚀');
}

// --- بوابة ولي الأمر ---
async function loadParentView() {
    if (!db) return;
    const s = loggedStudent;
    document.getElementById('parentStudentInfo').innerHTML = `
        <strong>اسم الطالب:</strong> ${s.full_name} | <strong>المرحلة:</strong> ${s.stage_name || '-'} | <strong>الشعبة:</strong> (${s.section_name || 'أ'})
    `;
    const { data: grades } = await db.from('grades_summary').select('*').eq('student_id', s.id).eq('is_exported', true);
    let grandTotal = 0, count = 0, failed = 0;

    document.getElementById('parentGradesBody').innerHTML = (grades || []).map(g => {
        const scoreToCount = g.final_grade > 0 ? parseFloat(g.final_grade) : parseFloat(g.annual_effort);
        grandTotal += scoreToCount; count++;
        if (scoreToCount < 50) failed++;
        return `<tr>
            <td style="font-weight:bold;">${g.subject_name}</td>
            <td>${g.m1_t1}</td><td>${g.m2_t1}</td><td><b>${g.t1_avg}</b></td><td>${g.mid_year}</td>
            <td>${g.m1_t2}</td><td>${g.m2_t2}</td><td><b>${g.t2_avg}</b></td>
            <td style="background:#e0f2fe;"><b>${g.annual_effort}</b></td>
            <td>${g.final_exam || '-'}</td>
            <td style="background:#dcfce7;"><b>${g.final_grade || '-'}</b></td>
        </tr>`;
    }).join('') || '<tr><td colspan="11">لا توجد درجات معتمدة منشورة بعد</td></tr>';

    const avg = count > 0 ? (grandTotal / count).toFixed(2) : 0;
    const status = count === 0 ? '-' : (failed === 0 ? 'ناجح ✅' : `مكمل بـ (${failed}) ⚠️`);
    document.getElementById('parentCardSummary').innerHTML = `
        <span>المجموع الكلي: <b>${grandTotal.toFixed(1)}</b></span>
        <span>المعدل العام: <b>${avg}%</b></span>
        <span>النتيجة: <b>${status}</b></span>
    `;

    const { data: att } = await db.from('attendance').select('*').eq('student_id', s.id).order('att_date', { ascending: false });
    const records = att || [];
    const presentCount = records.filter(a => a.status === 'حاضر').length;
    const absentRecords = records.filter(a => a.status === 'غائب');

    document.getElementById('parentAttSummary').innerHTML = `
        <span class="badge-present">✅ أيام الحضور: ${presentCount}</span>
        <span class="badge-absent">❌ أيام الغياب: ${absentRecords.length}</span>
    `;

    document.getElementById('parentAttBody').innerHTML = records.map(a => `
        <tr><td>${a.att_date}</td><td>${a.subject_name || '-'}</td><td style="color:${a.status === 'غائب' ? '#dc2626' : '#16a34a'}; font-weight:bold;">${a.status}</td></tr>
    `).join('') || '<tr><td colspan="3">لا توجد سجلات حضور مسجلة</td></tr>';
}

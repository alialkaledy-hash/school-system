// ========================================================
// 1. إعدادات الاتصال وأسماء الجداول وحالة الجلسة
// ========================================================
const SUPABASE_URL = 'ضع_رابط_مشروعك_هنا';
const SUPABASE_KEY = 'ضع_مفتاح_ANON_KEY_هنا';
const STUDENTS_TABLE = 'students';
const TEACHERS_TABLE = 'teachers';
const SUBJECTS_TABLE = 'subjects';

let supabaseClient = null;
let allStudents = [];
let allTeachers = [];
let allSubjects = [];

let schoolStages = JSON.parse(localStorage.getItem('school_stages') || '["الأول متوسط","الثاني متوسط","الثالث متوسط","الرابع","الخامس","السادس"]');
let schoolSections = JSON.parse(localStorage.getItem('school_sections') || '["أ","ب","ج","د"]');
let allHolidays = JSON.parse(localStorage.getItem('school_holidays') || '[]');
let masterWeeklySchedule = JSON.parse(localStorage.getItem('school_weekly_schedule') || '{}');
let subjectRubrics = JSON.parse(localStorage.getItem('subject_rubrics') || '{}');

// سجلات الحوكمة والإشراف وحضور الموظفين
let gradeGovernance = JSON.parse(localStorage.getItem('grade_governance') || '{}');
let supervisorVisits = JSON.parse(localStorage.getItem('supervisor_visits') || '[]');
let staffAttendanceLog = JSON.parse(localStorage.getItem('staff_attendance_log') || '{}');

let currentSession = {
  role: 'admin', // admin | principal | supervisor | teacher | parent
  userId: 'admin',
  displayName: 'الآدمن / الإدارة',
  subjectFilter: null // للمشرف الاختصاصي أو المدرس
};

let currentActiveTab = 'students-tab';
let currentLayoutMode = 'split';
let selectedAuditStage = null;
let selectedAuditSection = null;

const DEFAULT_RUBRIC = [
  { key: 'c1', label: 'نشاط صفي', max: 40 },
  { key: 'ext', label: 'نشاط لاصفي', max: 30 },
  { key: 'beh', label: 'سلوك ومواظبة', max: 30 }
];

const AVATAR_BOY = "data:image/svg+xml;charset=utf-8," + encodeURIComponent("<svg xmlns='http://w3.org' viewBox='0 0 100 100'><rect width='100' height='100' fill='#dbeafe'/><circle cx='50' cy='38' r='18' fill='#2563eb'/><path d='M20 88 C20 65, 80 65, 80 88' fill='#2563eb'/></svg>");
const AVATAR_GIRL = "data:image/svg+xml;charset=utf-8," + encodeURIComponent("<svg xmlns='http://w3.org' viewBox='0 0 100 100'><rect width='100' height='100' fill='#fce7f3'/><circle cx='50' cy='38' r='18' fill='#db2777'/><path d='M20 88 C20 65, 80 65, 80 88' fill='#db2777'/></svg>");

// ========================================================
// 2. بوابة الدخول الموحدة وتوزيع الصلاحيات + واجهة ولي الأمر
// ========================================================
function selectLoginRole(role, btnEl) {
  document.querySelectorAll('.role-btn').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');

  document.querySelectorAll('.login-role-form').forEach(f => f.style.display = 'none');
  const target = document.getElementById('login-form-' + role);
  if (target) target.style.display = 'block';
}

function populateLoginDropdowns() {
  const teacherSel = document.getElementById('login-teacher-select');
  if (teacherSel) {
    if (allTeachers.length === 0) {
      teacherSel.innerHTML = `<option value="demo_teacher">مدرس تجريبي (أضف مدرسين من لوحة الآدمن)</option>`;
    } else {
      teacherSel.innerHTML = allTeachers.map(t => `<option value="${t.username}">${t.name} — مادة: ${t.subject || 'غير محددة'}</option>`).join('');
    }
  }

  const supSel = document.getElementById('login-supervisor-select');
  if (supSel) {
    let opts = `<option value="general">مشرف إداري عام (الاطلاع على كافة المدرسين والنتائج)</option>`;
    const uniqueSupSubjects = Array.from(new Set(supervisorVisits.filter(v => v.type === 'اختصاص مادة' && v.subject).map(v => v.subject)));
    const allSubNames = Array.from(new Set([...allSubjects.map(s => s.subject_name), ...uniqueSupSubjects]));
    allSubNames.forEach(sub => {
      opts += `<option value="sub:${sub}">مشرف اختصاص مادة: (${sub})</option>`;
    });
    supSel.innerHTML = opts;
  }
}

function performLogin(role) {
  if (role === 'admin') {
    const pass = document.getElementById('login-admin-pass').value;
    if (pass !== 'admin123') return alert('❌ رمز دخول الآدمن غير صحيح (الافتراضي: admin123)');
    currentSession = { role: 'admin', userId: 'admin', displayName: '🛡️ الآدمن (صلاحية كاملة)', subjectFilter: null };
  } 
  else if (role === 'principal') {
    const pass = document.getElementById('login-principal-pass').value;
    if (pass !== '1234') return alert('❌ رمز دخول المدير غير صحيح (الافتراضي: 1234)');
    currentSession = { role: 'principal', userId: 'principal', displayName: '👔 مدير المدرسة', subjectFilter: null };
  } 
  else if (role === 'supervisor') {
    const pass = document.getElementById('login-supervisor-pass').value;
    if (pass !== '5555') return alert('❌ رمز الدخول الإشرافي غير صحيح (الافتراضي: 5555)');
    const supChoice = document.getElementById('login-supervisor-select').value;
    if (supChoice.startsWith('sub:')) {
      const subName = supChoice.replace('sub:', '');
      currentSession = { role: 'supervisor', userId: 'supervisor', displayName: `📋 مشرف مادة (${subName})`, subjectFilter: subName };
    } else {
      currentSession = { role: 'supervisor', userId: 'supervisor', displayName: '📋 المشرف الإداري العام', subjectFilter: null };
    }
  } 
  else if (role === 'teacher') {
    const tUser = document.getElementById('login-teacher-select').value;
    const tObj = allTeachers.find(t => t.username === tUser);
    currentSession = {
      role: 'teacher',
      userId: tUser,
      displayName: tObj ? `👨‍🏫 المدرس: ${tObj.name}` : '👨‍🏫 المدرس',
      subjectFilter: tObj ? tObj.subject : null
    };
  } 
  else if (role === 'parent') {
    const q = document.getElementById('login-parent-query').value.trim();
    if (!q) return alert('يرجى إدخال رقم القيد العام أو اسم الطالب');
    const student = allStudents.find(s => (s.reg_number && s.reg_number === q) || s.full_name.includes(q));
    if (!student) return alert('⚠️ لم يتم العثور على طالب مطابق. تأكد من رقم القيد أو الاسم.');
    openParentPortal(student);
    return;
  }

  document.getElementById('login-gate-overlay').style.display = 'none';
  document.getElementById('parent-portal-view').style.display = 'none';
  document.getElementById('main-app-wrapper').style.display = 'block';
  applyRolePermissionsUI();
}

function logoutPortal() {
  document.getElementById('main-app-wrapper').style.display = 'none';
  document.getElementById('parent-portal-view').style.display = 'none';
  document.getElementById('login-gate-overlay').style.display = 'flex';
  populateLoginDropdowns();
}

function applyRolePermissionsUI() {
  const badge = document.getElementById('active-user-badge');
  if (badge) badge.innerText = currentSession.displayName;

  const navBtns = document.querySelectorAll('#main-nav-tabs .nav-btn');
  const adminOnlyEls = document.querySelectorAll('.admin-only-el');

  // إظهار الكل مبدئياً ثم تخصيص الصلاحيات
  navBtns.forEach(b => b.style.display = 'inline-block');
  adminOnlyEls.forEach(el => el.style.display = 'inline-block');

  const tfRoleBox = document.getElementById('tf-role-selector-box');
  const tfAdminSubBox = document.getElementById('tf-admin-subject-box');
  if (tfRoleBox) tfRoleBox.style.display = 'block';
  if (tfAdminSubBox) tfAdminSubBox.style.display = 'block';

  if (currentSession.role === 'teacher') {
    // المدرس يرى بوابته (حقل المدرس) والجدول الأسبوعي فقط
    adminOnlyEls.forEach(el => el.style.display = 'none');
    navBtns.forEach(b => {
      const tab = b.dataset.tab;
      b.style.display = (tab === 'teacher-field-tab' || tab === 'subjects-tab') ? 'inline-block' : 'none';
    });
    const tfRoleSelect = document.getElementById('tf-viewer-role');
    if (tfRoleSelect) tfRoleSelect.value = currentSession.userId;
    if (tfRoleBox) tfRoleBox.style.display = 'none';
    if (tfAdminSubBox) tfAdminSubBox.style.display = 'none';

    const targetBtn = document.querySelector('[data-tab="teacher-field-tab"]');
    switchTab('teacher-field-tab', targetBtn);
  } 
  else if (currentSession.role === 'supervisor') {
    // المشرف يرى حقل الإشراف والنتائج والملاك
    adminOnlyEls.forEach(el => el.style.display = 'none');
    navBtns.forEach(b => {
      const tab = b.dataset.tab;
      b.style.display = (tab === 'supervisor-tab' || tab === 'results-tab' || tab === 'teachers-tab') ? 'inline-block' : 'none';
    });
    const targetBtn = document.querySelector('[data-tab="supervisor-tab"]');
    switchTab('supervisor-tab', targetBtn);
  } 
  else if (currentSession.role === 'principal') {
    // المدير يرى نافذة المدير والنتائج وكافة التفاصيل
    const targetBtn = document.querySelector('[data-tab="principal-tab"]');
    switchTab('principal-tab', targetBtn);
  } 
  else {
    // الآدمن يرى كافة التبويبات الثمانية
    const targetBtn = document.querySelector('[data-tab="students-tab"]');
    switchTab('students-tab', targetBtn);
  }
}

// واجهة ولي الأمر المستقلة (عرض البطاقة الرسمية + الغيابات + السلوك)
function openParentPortal(st) {
  document.getElementById('login-gate-overlay').style.display = 'none';
  document.getElementById('main-app-wrapper').style.display = 'none';
  document.getElementById('parent-portal-view').style.display = 'block';

  const schoolName = (document.getElementById('school-name-display').innerText || '').replace('🏫 ', '').trim();
  document.getElementById('parent-portal-school-name').innerText = `${schoolName} — وزارة التربية العراقية`;

  const principalName = localStorage.getItem('principal_name') || 'مدير المدرسة';
  const currentYear = new Date().getFullYear();

  const stageSubjectNames = allSubjects.filter(s => s.stage_name === st.stage).map(s => s.subject_name);
  const recordedSubjectNames = Object.keys(st.detailed_grades || {});
  const gradeSubjectNames = Object.keys(st.grades || {});
  const allDisplaySubjects = Array.from(new Set([...stageSubjectNames, ...recordedSubjectNames, ...gradeSubjectNames]));

  if (allDisplaySubjects.length === 0) {
    allDisplaySubjects.push('التربية الإسلامية', 'اللغة العربية', 'اللغة الإنكليزية', 'الاجتماعيات', 'الرياضيات', 'الأحياء', 'الكيمياء', 'الفيزياء', 'الحاسوب');
  }

  let rowsHtml = '';
  let grandTotal = 0;
  let failedD1 = [];
  let failedD2 = [];

  allDisplaySubjects.forEach(subName => {
    const rec = (st.detailed_grades && st.detailed_grades[subName]) ? st.detailed_grades[subName] : {};
    const calc = computeIraqiSubjectRecord(rec);
    const fallbackGrade = (st.grades && st.grades[subName] !== undefined) ? Number(st.grades[subName]) : 0;

    const finalD1 = calc.final_grade || fallbackGrade;
    const afterIkmal = calc.needs_ikmal && calc.after_ikmal ? calc.after_ikmal : '';
    const effective = afterIkmal ? Number(afterIkmal) : finalD1;

    if (effective > 0) grandTotal += effective;
    if (finalD1 > 0 && finalD1 < 50) failedD1.push(subName);
    if (effective > 0 && effective < 50) failedD2.push(subName);

    rowsHtml += `
      <tr>
        <td style="font-weight:bold; background:#fef9c3;">${subName}</td>
        <td>${calc.term1_avg || '-'}</td>
        <td>${calc.midyear || '-'}</td>
        <td>${calc.term2_avg || '-'}</td>
        <td style="font-weight:bold;">${calc.saee || '-'}</td>
        <td>${calc.final_exam || '-'}</td>
        <td style="font-weight:bold; color:#1d4ed8;">${finalD1 || '-'}</td>
        <td>${calc.needs_ikmal ? (calc.ikmal_exam || '-') : '-'}</td>
        <td style="font-weight:bold; color:#15803d;">${afterIkmal || '-'}</td>
      </tr>
    `;
  });

  const isPassedD1 = failedD1.length === 0;
  const d1ResultText = isPassedD1 ? 'ناجح (الدور الأول)' : (failedD1.length <= 2 ? `مكمل بـ (${failedD1.join('، ')})` : 'راسب');
  const d2ResultText = failedD2.length === 0 ? 'ناجح (الدور الثاني)' : 'راسب';

  const resultSummaryHtml = isPassedD1
    ? `<div style="margin-top:14px; border:1px solid #1e3a8a; padding:10px; border-radius:6px; background:#ffffff; text-align:center;">
         <strong>النتيجة النهائية:</strong> <span style="color:#16a34a; font-weight:bold; font-size:15px;">${d1ResultText}</span>
       </div>`
    : `<div style="display:grid; grid-template-columns: 1fr 1fr; gap:12px; margin-top:14px; border:1px solid #1e3a8a; padding:10px; border-radius:6px; background:#ffffff;">
         <div><strong>نتيجة الدور الأول:</strong> <span style="color:#d97706; font-weight:bold;">${d1ResultText}</span></div>
         <div><strong>نتيجة الدور الثاني:</strong> <span style="color:#15803d; font-weight:bold;">${d2ResultText}</span></div>
       </div>`;

  // سجل الغيابات والملاحظات لولي الأمر
  const attEntries = Object.entries(st.attendance_log || {});
  const absences = attEntries.filter(([, v]) => v.status === 'غائب');
  const attHtml = attEntries.length === 0
    ? '<p style="color:#64748b;">لا توجد غيابات مسجلة للطالب.</p>'
    : attEntries.map(([dt, info]) => `<div style="padding:4px 0; border-bottom:1px dashed #cbd5e1;">📅 <strong>${dt}:</strong> ${info.status} ${info.note ? `(${info.note})` : ''}</div>`).join('');

  document.getElementById('parent-portal-content').innerHTML = `
    <div class="iraqi-card">
      <div style="text-align:center; background:#1e3a8a; color:white; padding:8px; border-radius:6px; margin-bottom:12px;">
        <h2 style="margin:0;">بطاقة الدرجات النهائية للعام الدراسي (${currentYear - 1} - ${currentYear})</h2>
      </div>

      <div class="iraqi-card-header">
        <div>
          <p style="margin:4px 0;"><strong>اسم الطالب:</strong> ${st.full_name}</p>
          <p style="margin:4px 0;"><strong>صفه وشعبته:</strong> ${st.stage} — شعبة (${st.section})</p>
          <p style="margin:4px 0;"><strong>رقمه في سجل القيد العام:</strong> ${st.reg_number || 'غير مسجل'}</p>
        </div>
        <div style="text-align:center;">
          <div style="font-size:28px;">🇮🇶</div>
          <strong style="color:#1e3a8a;">وزارة التربية العراقية</strong>
        </div>
        <div style="text-align:left;">
          <p style="margin:4px 0;"><strong>تقييم السلوك:</strong> ${st.behavior || 'جيد جداً'}</p>
          <p style="margin:4px 0;"><strong>حالة الدوام:</strong> ${st.status || 'مستمر بالدراسة'}</p>
        </div>
      </div>

      <table class="iraqi-table" style="width:100%;">
        <thead>
          <tr>
            <th>الدروس</th>
            <th>معدل الفصل الأول</th>
            <th>درجة نصف السنة</th>
            <th>معدل الفصل الثاني</th>
            <th>درجة السعي السنوي</th>
            <th>درجة الامتحان النهائي</th>
            <th>الدرجة النهائية</th>
            <th>درجة الإكمال</th>
            <th>الدرجة النهائية بعد الإكمال</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
          <tr style="background:#fef08a; font-weight:bold;">
            <td>المجموع الكلي</td>
            <td colspan="8" style="font-size:16px; color:#1e3a8a;">${grandTotal}</td>
          </tr>
        </tbody>
      </table>

      ${resultSummaryHtml}

      <div style="display:flex; justify-content:space-between; margin-top:20px; padding-top:10px; font-weight:bold;">
        <span>توقيع ولي الأمر: ...................</span>
        <span>مدير المدرسة: ${principalName}</span>
      </div>
    </div>

    <div class="card-box no-print" style="margin-top: 14px;">
      <h3>📅 سجل الحضور والغياب وملاحظات المدرسة (${absences.length} أيام غياب)</h3>
      <div style="margin-top: 8px;">${attHtml}</div>
    </div>
  `;
}

// ========================================================
// 3. دوال الواجهة، الدبل كليك للتكبير، زر Esc، وتقسيم الشاشة
// ========================================================
function showStatusBanner(msg, isError = false) {
  const bar = document.getElementById('db-status-bar');
  if (!bar) return;
  bar.style.display = 'block';
  bar.style.background = isError ? '#fee2e2' : '#fef3c7';
  bar.style.color = isError ? '#991b1b' : '#92400e';
  bar.innerText = msg;
}

function setLayoutMode(mode) {
  currentLayoutMode = mode;
  const rightBox = document.getElementById('right-panel-box');
  const leftBox = document.getElementById('left-panel-box');
  const resizer = document.getElementById('panel-resizer');
  if (!rightBox || !leftBox) return;

  if (mode === 'split') {
    rightBox.style.display = 'block';
    leftBox.style.display = 'block';
    rightBox.style.width = '38%';
    rightBox.style.flex = 'none';
    leftBox.style.flex = '1';
    if (resizer) resizer.style.display = 'flex';
  } else if (mode === 'full-left') {
    rightBox.style.display = 'none';
    if (resizer) resizer.style.display = 'none';
    leftBox.style.display = 'block';
    leftBox.style.width = '100%';
    leftBox.style.flex = '1';
  } else if (mode === 'full-right') {
    leftBox.style.display = 'none';
    if (resizer) resizer.style.display = 'none';
    rightBox.style.display = 'block';
    rightBox.style.width = '100%';
    rightBox.style.flex = '1';
  }
}

function toggleHeaderExpand() {
  setLayoutMode(currentLayoutMode === 'split' ? 'full-left' : 'split');
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    const reportCard = document.getElementById('official-report-card-container');
    if (currentActiveTab === 'results-tab' && reportCard && reportCard.style.display !== 'none') {
      closeOfficialReportCard();
      return;
    }
    if (currentActiveTab === 'sections-tab') {
      if (selectedAuditSection) {
        openStageSections(selectedAuditStage);
        return;
      }
      if (selectedAuditStage) {
        showStagesOverview();
        return;
      }
    }
    if (currentLayoutMode !== 'split') {
      setLayoutMode('split');
      return;
    }
  }
});

function initPanelResizer() {
  const resizer = document.getElementById('panel-resizer');
  const rightBox = document.getElementById('right-panel-box');
  const workspace = document.getElementById('main-workspace');
  if (!resizer || !rightBox || !workspace) return;

  let isDragging = false;
  resizer.addEventListener('mousedown', (e) => {
    isDragging = true;
    resizer.classList.add('active');
    document.body.style.cursor = 'col-resize';
    e.preventDefault();
  });

  document.addEventListener('mousemove', (e) => {
    if (!isDragging) return;
    const rect = workspace.getBoundingClientRect();
    const newRightWidth = rect.right - e.clientX;
    if (newRightWidth >= 240 && newRightWidth <= rect.width - 280) {
      rightBox.style.width = newRightWidth + 'px';
      rightBox.style.flex = 'none';
    }
  });

  document.addEventListener('mouseup', () => {
    if (isDragging) {
      isDragging = false;
      resizer.classList.remove('active');
      document.body.style.cursor = '';
    }
  });
}

function updateContextualExportBar() {
  const titleEl = document.getElementById('export-context-title');
  const noGradesBtn = document.getElementById('btn-print-no-grades');
  if (!titleEl || !noGradesBtn) return;

  const tabMeta = {
    'students-tab': { title: '📄 تصدير وطباعة: سجل البطاقة المدرسية', hasGrades: true },
    'teachers-tab': { title: '📄 تصدير وطباعة: كشف الملاك والمدرسين', hasGrades: false },
    'sections-tab': { title: '📄 تصدير وطباعة: جرد الشعب والمراحل', hasGrades: true },
    'subjects-tab': { title: '📄 تصدير وطباعة: المواد والجدول الأسبوعي', hasGrades: false },
    'teacher-field-tab': { title: '📄 تصدير وطباعة: سجل المدرس المعروض', hasGrades: true },
    'results-tab': { title: '📄 تصدير وطباعة: النتائج النهائية / بطاقة الدرجات', hasGrades: true },
    'principal-tab': { title: '📄 تصدير وطباعة: سجل المدير وحضور الملاك', hasGrades: false },
    'supervisor-tab': { title: '📄 تصدير وطباعة: سجل الزيارات الإشرافية', hasGrades: false }
  };

  const info = tabMeta[currentActiveTab] || { title: '📄 تصدير وطباعة', hasGrades: true };
  titleEl.innerText = info.title;
  noGradesBtn.style.display = info.hasGrades ? 'inline-flex' : 'none';
}

function switchTab(tabId, btnElement) {
  currentActiveTab = tabId;
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  if (btnElement) btnElement.classList.add('active');

  document.querySelectorAll('.tab-section').forEach(sec => sec.classList.remove('active'));
  const rightEl = document.getElementById('right-' + tabId);
  const leftEl = document.getElementById('left-' + tabId);
  if (rightEl) rightEl.classList.add('active');
  if (leftEl) leftEl.classList.add('active');

  updateContextualExportBar();

  if (tabId === 'sections-tab') showStagesOverview();
  if (tabId === 'subjects-tab') renderSubjectsSummary();
  if (tabId === 'teacher-field-tab') renderTeacherField();
  if (tabId === 'results-tab') renderResultsTab();
  if (tabId === 'principal-tab') renderPrincipalDashboard();
  if (tabId === 'supervisor-tab') renderSupervisorDashboard();
}

function switchSubjectSubView(viewName) {
  document.querySelectorAll('.subject-subview').forEach(el => el.style.display = 'none');
  const target = document.getElementById('subview-' + viewName);
  if (target) target.style.display = 'block';
}

function switchTfSubView(viewName) {
  document.querySelectorAll('.tf-subview').forEach(el => el.style.display = 'none');
  const target = document.getElementById('tf-subview-' + viewName);
  if (target) target.style.display = 'block';
  renderTeacherField();
}

function switchPrincipalSubView(viewName) {
  document.getElementById('principal-subview-staff-attendance').style.display = viewName === 'staff-attendance' ? 'block' : 'none';
  document.getElementById('principal-subview-governance-log').style.display = viewName === 'governance-log' ? 'block' : 'none';
  renderPrincipalDashboard();
}

function switchSupervisorSubView(viewName) {
  document.getElementById('supervisor-subview-visits-log').style.display = viewName === 'visits-log' ? 'block' : 'none';
  document.getElementById('supervisor-subview-teachers-overview').style.display = viewName === 'teachers-overview' ? 'block' : 'none';
  renderSupervisorDashboard();
}

function editSchoolName() {
  const displayEl = document.getElementById('school-name-display');
  const current = displayEl.innerText.replace('🏫 ', '').trim();
  const newName = prompt('أدخل اسم المدرسة الجديد:', current);
  if (!newName || !newName.trim()) return;

  const cleanName = newName.trim();
  displayEl.innerText = '🏫 ' + cleanName;
  localStorage.setItem('school_name', cleanName);

  if (supabaseClient) {
    supabaseClient.from('school_settings').upsert({ id: 1, school_name: cleanName }).then(() => {});
  }
}

function editPrincipalName() {
  const current = localStorage.getItem('principal_name') || 'مدير المدرسة';
  const newName = prompt('أدخل اسم مدير المدرسة ليظهر في بطاقات الدرجات:', current);
  if (!newName || !newName.trim()) return;
  localStorage.setItem('principal_name', newName.trim());
  if (currentActiveTab === 'results-tab') renderResultsTab();
}
// ========================================================
// 4. الحسابات العراقية الرسمية + قفل الإكمال للناجح تلقائياً
// ========================================================
function calculateAgeFromBirthYear() {
  const birthInput = document.getElementById('student-birth-year');
  const ageInput = document.getElementById('student-age');
  if (!birthInput || !ageInput) return;

  const yearVal = parseInt(birthInput.value);
  const currentYear = new Date().getFullYear();
  if (yearVal && yearVal >= 1990 && yearVal <= currentYear) {
    ageInput.value = `${currentYear - yearVal} سنة`;
  } else {
    ageInput.value = '';
  }
}

function updateDefaultAvatar(type) {
  const genderEl = document.getElementById(`${type}-gender`);
  const preview = document.getElementById(`${type}-photo-preview`);
  if (!genderEl || !preview) return;
  if (!preview.dataset.customImage) {
    preview.src = (genderEl.value === 'أنثى') ? AVATAR_GIRL : AVATAR_BOY;
  }
}

function previewImage(input, previewId) {
  if (input.files && input.files[0]) {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = document.getElementById(previewId);
      img.src = e.target.result;
      img.dataset.customImage = "true";
    };
    reader.readAsDataURL(input.files[0]);
  }
}

function getRubricForSubject(subjectName) {
  const saved = subjectRubrics[subjectName];
  if (saved && saved.length === 3) return saved;
  return JSON.parse(JSON.stringify(DEFAULT_RUBRIC));
}

function customizeSubjectRubric() {
  const subjectName = getActiveSubjectForTeacherField();
  const current = getRubricForSubject(subjectName);
  const updated = [];
  let sumMax = 0;

  alert(`تخصيص مفردات النشاط لمادة (${subjectName}):\nسيتم سؤالك عن اسم كل خانة من الخانات الثلاث ودرجتها العظمى (يفضل أن يكون مجموعها = 100).`);

  for (let i = 0; i < 3; i++) {
    const newLabel = prompt(`اسم المفردة رقم (${i + 1}):`, current[i].label);
    if (newLabel === null) return;
    const newMaxStr = prompt(`الدرجة العظمى لمفردة (${newLabel || current[i].label}):`, current[i].max);
    if (newMaxStr === null) return;
    const maxVal = parseInt(newMaxStr) || 0;
    sumMax += maxVal;
    updated.push({
      key: current[i].key,
      label: newLabel.trim() || current[i].label,
      max: maxVal
    });
  }

  if (sumMax !== 100) {
    if (!confirm(`⚠️ تنبيه: مجموع الدرجات العظمى المدخلة هو (${sumMax}) وليس (100). هل تريد حفظها على أي حال؟`)) {
      return;
    }
  }

  subjectRubrics[subjectName] = updated;
  localStorage.setItem('subject_rubrics', JSON.stringify(subjectRubrics));
  renderTeacherField();
}

// حساب سجل المادة الواحد بالكامل (ف1 + نصف السنة + ف2 + السعي + أخير السنة + الإكمال للراسبين فقط)
function computeIraqiSubjectRecord(rec) {
  const r = rec || {};

  // الفصل الأول: الشهر الأول
  const m1_act_sum = (Number(r.m1_c1) || 0) + (Number(r.m1_ext) || 0) + (Number(r.m1_beh) || 0);
  const m1_writ = Number(r.m1_writ) || 0;
  const m1_final = (m1_act_sum > 0 || m1_writ > 0) ? Math.round((m1_act_sum + m1_writ) / 2) : 0;

  // الفصل الأول: الشهر الثاني
  const m2_act_sum = (Number(r.m2_c1) || 0) + (Number(r.m2_ext) || 0) + (Number(r.m2_beh) || 0);
  const m2_writ = Number(r.m2_writ) || 0;
  const m2_final = (m2_act_sum > 0 || m2_writ > 0) ? Math.round((m2_act_sum + m2_writ) / 2) : 0;

  // معدل الفصل الأول + نصف السنة
  const term1_avg = (m1_final > 0 || m2_final > 0) ? Math.round((m1_final + m2_final) / 2) : 0;
  const midyear = Number(r.midyear) || 0;

  // الفصل الثاني: الشهر الأول
  const t2_m1_act_sum = (Number(r.t2_m1_c1) || 0) + (Number(r.t2_m1_ext) || 0) + (Number(r.t2_m1_beh) || 0);
  const t2_m1_writ = Number(r.t2_m1_writ) || 0;
  const t2_m1_final = (t2_m1_act_sum > 0 || t2_m1_writ > 0) ? Math.round((t2_m1_act_sum + t2_m1_writ) / 2) : 0;

  // الفصل الثاني: الشهر الثاني
  const t2_m2_act_sum = (Number(r.t2_m2_c1) || 0) + (Number(r.t2_m2_ext) || 0) + (Number(r.t2_m2_beh) || 0);
  const t2_m2_writ = Number(r.t2_m2_writ) || 0;
  const t2_m2_final = (t2_m2_act_sum > 0 || t2_m2_writ > 0) ? Math.round((t2_m2_act_sum + t2_m2_writ) / 2) : 0;

  // معدل الفصل الثاني
  const term2_avg = (t2_m1_final > 0 || t2_m2_final > 0) ? Math.round((t2_m1_final + t2_m2_final) / 2) : 0;

  // السعي السنوي
  const saee_parts = [term1_avg, midyear, term2_avg].filter(v => v > 0);
  const saee = saee_parts.length > 0 ? Math.round(saee_parts.reduce((a, b) => a + b, 0) / saee_parts.length) : 0;

  // امتحان أخير السنة (الدور الأول) والدرجة النهائية
  const hasFinalExam = r.final_exam !== '' && r.final_exam !== undefined && r.final_exam !== null;
  const final_exam = hasFinalExam ? Number(r.final_exam) : 0;
  const total_sum = saee + final_exam;
  const final_grade = hasFinalExam ? Math.round(total_sum / 2) : saee;

  // تفعيل الإكمال (الدور الثاني) حصراً إذا امتحن أخير السنة وكانت درجته النهائية أقل من 50
  const needs_ikmal = hasFinalExam && final_grade < 50;
  const hasIkmalExam = needs_ikmal && r.ikmal_exam !== '' && r.ikmal_exam !== undefined && r.ikmal_exam !== null;
  const ikmal_exam = hasIkmalExam ? Number(r.ikmal_exam) : 0;
  const after_ikmal = hasIkmalExam ? Math.round((saee + ikmal_exam) / 2) : 0;

  const effective_grade = hasIkmalExam ? after_ikmal : final_grade;

  return {
    m1_act_sum, m1_final,
    m2_act_sum, m2_final,
    term1_avg, midyear,
    t2_m1_act_sum, t2_m1_final,
    t2_m2_act_sum, t2_m2_final,
    term2_avg, saee,
    final_exam, total_sum, final_grade,
    needs_ikmal, ikmal_exam, after_ikmal,
    effective_grade
  };
}

function getStudentOverallResult(st) {
  const gradesObj = st.grades || {};
  const entries = Object.entries(gradesObj).filter(([, v]) => v !== '' && v !== null && !isNaN(Number(v)));
  if (entries.length === 0) {
    return { total: 0, avg: 0, failedSubjects: [], statusText: 'لا توجد درجات', badgeColor: '#64748b' };
  }

  let total = 0;
  let failedSubjects = [];
  entries.forEach(([subName, val]) => {
    const num = Number(val);
    total += num;
    if (num < 50) failedSubjects.push(subName);
  });

  const avg = (total / entries.length).toFixed(1);
  if (failedSubjects.length === 0) {
    // ناجح من الدور الأول فقط دون ذكر الدور الثاني
    return { total, avg, failedSubjects, statusText: 'ناجح (الدور الأول)', badgeColor: '#16a34a' };
  } else if (failedSubjects.length <= 2) {
    return { total, avg, failedSubjects, statusText: `مكمل (${failedSubjects.join('، ')})`, badgeColor: '#d97706' };
  } else {
    return { total, avg, failedSubjects, statusText: `راسب (${failedSubjects.length} دروس)`, badgeColor: '#dc2626' };
  }
}

// ========================================================
// 5. التهيئة وتحميل البيانات عند فتح الصفحة
// ========================================================
document.addEventListener('DOMContentLoaded', async () => {
  const savedSchool = localStorage.getItem('school_name');
  if (savedSchool) {
    document.getElementById('school-name-display').innerText = '🏫 ' + savedSchool;
    const loginTitle = document.getElementById('login-school-title');
    if (loginTitle) loginTitle.innerText = savedSchool;
  }

  const todayIso = new Date().toISOString().split('T')[0];
  ['tf-attendance-date', 'staff-attendance-date', 'sup-visit-date'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = todayIso;
  });

  initPanelResizer();
  updateContextualExportBar();
  syncDynamicStagesAndSectionsUI();
  updateDefaultAvatar('student');
  updateDefaultAvatar('teacher');
  renderHolidays();

  try {
    if (window.supabase && SUPABASE_URL.startsWith('http')) {
      supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
      await refreshAllData();
    } else {
      showStatusBanner('⚠️ تنبيه: لم يتم إدخال رابط ومفتاح Supabase في ملف app.js بعد. النظام يعمل الآن بالوضع التجريبي المحلي.');
      loadFromLocalFallback();
    }
  } catch (err) {
    showStatusBanner('⚠️ تعذر الاتصال بـ Supabase: ' + err.message, true);
    loadFromLocalFallback();
  }
});

function loadFromLocalFallback() {
  allStudents = JSON.parse(localStorage.getItem('local_students') || '[]');
  allTeachers = JSON.parse(localStorage.getItem('local_teachers') || '[]');
  allSubjects = JSON.parse(localStorage.getItem('local_subjects') || '[]');
  renderAllViews();
}

function saveToLocalFallback() {
  localStorage.setItem('local_students', JSON.stringify(allStudents));
  localStorage.setItem('local_teachers', JSON.stringify(allTeachers));
  localStorage.setItem('local_subjects', JSON.stringify(allSubjects));
}

async function refreshAllData() {
  if (!supabaseClient) {
    saveToLocalFallback();
    renderAllViews();
    return;
  }

  try {
    const [stRes, tcRes, sbRes] = await Promise.all([
      supabaseClient.from(STUDENTS_TABLE).select('*').order('id', { ascending: false }),
      supabaseClient.from(TEACHERS_TABLE).select('*').order('id', { ascending: false }),
      supabaseClient.from(SUBJECTS_TABLE).select('*').order('id', { ascending: true })
    ]);

    if (stRes.error) {
      showStatusBanner(`⚠️ خطأ في قراءة جدول الطلاب (${STUDENTS_TABLE}): ${stRes.error.message}`, true);
    }

    allStudents = (stRes.data || []).map(s => ({
      ...s,
      full_name: s.full_name || s.name || s.student_name || 'بدون اسم',
      reg_number: s.reg_number || '',
      stage: s.stage || s.grade_level || schoolStages[0] || 'الأول متوسط',
      section: s.section || s.class_section || schoolSections[0] || 'أ',
      gender: s.gender || 'ذكر',
      birth_year: s.birth_year || '',
      status: s.status || 'مستمر بالدراسة',
      behavior: s.behavior || 'لم يُقيّم بعد',
      notes: s.notes || '',
      detailed_grades: s.detailed_grades || {},
      attendance_log: s.attendance_log || {}
    }));

    allTeachers = (tcRes.data || []).map(t => ({
      ...t,
      name: t.name || t.teacher_name || 'بدون اسم',
      gender: t.gender || 'ذكر',
      stage_section: t.stage_section || 'غير محدد'
    }));

    allSubjects = sbRes.data || [];
    renderAllViews();
  } catch (e) {
    showStatusBanner('⚠️ حدث خطأ أثناء جلب البيانات: ' + e.message, true);
  }
}

function renderAllViews() {
  syncDynamicStagesAndSectionsUI();
  populateDropdowns();
  populateLoginDropdowns();
  renderStudentsTable();
  renderTeachersList();
  renderSubjectsSummary();
  renderTeacherField();
  renderResultsTab();
  renderPrincipalDashboard();
  renderSupervisorDashboard();

  if (currentActiveTab === 'sections-tab') {
    if (selectedAuditStage && selectedAuditSection) {
      openSectionStudents(selectedAuditStage, selectedAuditSection);
    } else if (selectedAuditStage) {
      openStageSections(selectedAuditStage);
    } else {
      showStagesOverview();
    }
  }
}

// ========================================================
// 6. إدارة الطلاب + إدارة المراحل والشعب الديناميكية
// ========================================================
async function saveStudent() {
  const id = document.getElementById('student-id').value;
  const preview = document.getElementById('student-photo-preview');
  const payload = {
    full_name: document.getElementById('student-name').value.trim(),
    reg_number: document.getElementById('student-reg-number').value.trim(),
    gender: document.getElementById('student-gender').value,
    birth_year: document.getElementById('student-birth-year').value.trim(),
    stage: document.getElementById('student-stage').value,
    section: document.getElementById('student-section').value,
    status: document.getElementById('student-status').value,
    behavior: document.getElementById('student-behavior').value,
    phone_address: document.getElementById('student-phone').value.trim(),
    notes: document.getElementById('student-notes').value.trim(),
    photo_url: preview.src
  };

  if (!payload.full_name) return alert('يرجى إدخال اسم الطالب');

  if (supabaseClient) {
    if (id) {
      const { error } = await supabaseClient.from(STUDENTS_TABLE).update(payload).eq('id', id);
      if (error) return alert('خطأ في التعديل: ' + error.message);
    } else {
      const { error } = await supabaseClient.from(STUDENTS_TABLE).insert([payload]);
      if (error) return alert('خطأ في الحفظ: ' + error.message);
    }
    await refreshAllData();
  } else {
    if (id) {
      const idx = allStudents.findIndex(s => s.id == id);
      if (idx !== -1) allStudents[idx] = { ...allStudents[idx], ...payload };
    } else {
      allStudents.unshift({ id: Date.now(), ...payload, grades: {}, detailed_grades: {}, attendance_log: {} });
    }
    saveToLocalFallback();
    renderAllViews();
  }

  resetStudentForm();
}

function editStudentById(id) {
  if (currentSession.role === 'teacher' || currentSession.role === 'supervisor') return;
  const st = allStudents.find(s => s.id == id);
  if (!st) return;

  switchTab('students-tab', document.querySelector('[data-tab="students-tab"]'));

  document.getElementById('student-id').value = st.id;
  document.getElementById('student-name').value = st.full_name;
  document.getElementById('student-reg-number').value = st.reg_number || '';
  document.getElementById('student-gender').value = st.gender || 'ذكر';
  document.getElementById('student-birth-year').value = st.birth_year || '';
  calculateAgeFromBirthYear();
  document.getElementById('student-stage').value = st.stage;
  document.getElementById('student-section').value = st.section;
  document.getElementById('student-status').value = st.status || 'مستمر بالدراسة';
  document.getElementById('student-behavior').value = st.behavior || 'لم يُقيّم بعد';
  document.getElementById('student-phone').value = st.phone_address || '';
  document.getElementById('student-notes').value = st.notes || '';

  const preview = document.getElementById('student-photo-preview');
  const hasCustom = st.photo_url && !st.photo_url.startsWith('data:image/svg+xml');
  preview.src = hasCustom ? st.photo_url : (st.gender === 'أنثى' ? AVATAR_GIRL : AVATAR_BOY);
  preview.dataset.customImage = hasCustom ? "true" : "";
}

function resetStudentForm() {
  document.getElementById('student-id').value = '';
  document.getElementById('student-name').value = '';
  document.getElementById('student-reg-number').value = '';
  document.getElementById('student-birth-year').value = '';
  document.getElementById('student-age').value = '';
  document.getElementById('student-status').value = 'مستمر بالدراسة';
  document.getElementById('student-behavior').value = 'لم يُقيّم بعد';
  document.getElementById('student-phone').value = '';
  document.getElementById('student-notes').value = '';
  document.getElementById('student-photo-file').value = '';
  const preview = document.getElementById('student-photo-preview');
  delete preview.dataset.customImage;
  updateDefaultAvatar('student');
  document.getElementById('student-name').focus();
}

async function deleteStudent(id) {
  const st = allStudents.find(s => s.id == id);
  if (!st) return;
  if (!confirm(`⚠️ تحذير هام: هل أنت متأكد من حذف قيد الطالب (${st.full_name}) نهائياً؟`)) return;

  if (supabaseClient) {
    await supabaseClient.from(STUDENTS_TABLE).delete().eq('id', id);
    await refreshAllData();
  } else {
    allStudents = allStudents.filter(s => s.id != id);
    saveToLocalFallback();
    renderAllViews();
  }
}

function renderStudentsTable() {
  const q = document.getElementById('search-student-input').value.trim();
  const tbody = document.getElementById('students-tbody');
  tbody.innerHTML = '';

  const currentYear = new Date().getFullYear();
  const filtered = allStudents.filter(s => s.full_name.includes(q) || (s.reg_number || '').includes(q));
  filtered.forEach(st => {
    const hasCustom = st.photo_url && !st.photo_url.startsWith('data:image/svg+xml');
    const avatar = hasCustom ? st.photo_url : (st.gender === 'أنثى' ? AVATAR_GIRL : AVATAR_BOY);
    const gradesSummary = st.grades && Object.keys(st.grades).length > 0
      ? Object.entries(st.grades).map(([k, v]) => `${k}: ${v}`).join(' | ')
      : 'لا توجد درجات';
    const statusBadge = (st.status === 'منقطع' || st.status === 'مفصول')
      ? `<span style="color:#dc2626; font-weight:bold;">${st.status}</span>`
      : `<span style="color:#16a34a; font-weight:bold;">${st.status || 'مستمر بالدراسة'}</span>`;

    const birthAgeText = st.birth_year
      ? `${st.birth_year} (${currentYear - parseInt(st.birth_year)} سنة)`
      : '-';

    tbody.innerHTML += `
      <tr>
        <td><img src="${avatar}" style="width:40px; height:40px; border-radius:50%; object-fit:cover;"></td>
        <td><strong>${st.reg_number || '-'}</strong></td>
        <td><span class="clickable-name" onclick="editStudentById(${st.id})">${st.full_name}</span></td>
        <td>${birthAgeText}</td>
        <td>${st.stage} (${st.section})</td>
        <td>${statusBadge}</td>
        <td><strong>${st.behavior || 'لم يُقيّم بعد'}</strong></td>
        <td class="grade-col">${gradesSummary}</td>
        <td class="no-print">
          <button type="button" class="btn btn-blue" onclick="editStudentById(${st.id})">تعديل</button>
          <button type="button" class="btn btn-danger" onclick="deleteStudent(${st.id})">حذف</button>
        </td>
      </tr>
    `;
  });
}

function filterStudentsTable() { renderStudentsTable(); }

// إدارة المراحل والشعب الديناميكية
function saveStagesAndSectionsToStorage() {
  localStorage.setItem('school_stages', JSON.stringify(schoolStages));
  localStorage.setItem('school_sections', JSON.stringify(schoolSections));
  syncDynamicStagesAndSectionsUI();
}

function syncDynamicStagesAndSectionsUI() {
  document.querySelectorAll('.dynamic-stage-select').forEach(sel => {
    const prev = sel.value;
    sel.innerHTML = schoolStages.map(st => `<option value="${st}">${st}</option>`).join('');
    if (prev && schoolStages.includes(prev)) sel.value = prev;
  });

  document.querySelectorAll('.dynamic-stage-select-with-all').forEach(sel => {
    const prev = sel.value || 'all';
    sel.innerHTML = `<option value="all">جميع المراحل</option>` + schoolStages.map(st => `<option value="${st}">${st}</option>`).join('');
    sel.value = (prev === 'all' || schoolStages.includes(prev)) ? prev : 'all';
  });

  document.querySelectorAll('.dynamic-section-select').forEach(sel => {
    const prev = sel.value;
    sel.innerHTML = schoolSections.map(sec => `<option value="${sec}">شعبة ${sec}</option>`).join('');
    if (prev && schoolSections.includes(prev)) sel.value = prev;
  });

  document.querySelectorAll('.dynamic-section-select-with-all').forEach(sel => {
    const prev = sel.value || 'all';
    sel.innerHTML = `<option value="all">جميع الشعب</option>` + schoolSections.map(sec => `<option value="${sec}">شعبة ${sec}</option>`).join('');
    sel.value = (prev === 'all' || schoolSections.includes(prev)) ? prev : 'all';
  });

  const stagesCbBox = document.getElementById('stages-checkboxes');
  if (stagesCbBox) {
    stagesCbBox.innerHTML = schoolStages.map(st => `<label><input type="checkbox" class="stage-cb" value="${st}" onchange="toggleSections()"> ${st}</label>`).join('');
  }
  const sectionsCbBox = document.getElementById('sections-checkboxes-list');
  if (sectionsCbBox) {
    sectionsCbBox.innerHTML = schoolSections.map(sec => `<label><input type="checkbox" class="section-cb" value="${sec}" onchange="syncAllSectionsCheckbox()"> شعبة ${sec}</label>`).join('');
  }

  const tagsBox = document.getElementById('manage-sections-tags');
  if (tagsBox) {
    tagsBox.innerHTML = schoolSections.map((sec, idx) => `
      <span style="background:#eff6ff; border:1px solid #93c5fd; color:#1e3a8a; padding:4px 8px; border-radius:8px; font-size:12px; display:inline-flex; align-items:center; gap:6px;">
        <strong>شعبة (${sec})</strong>
        <span style="cursor:pointer; color:#0284c7;" onclick="editSectionName(${idx})">✏️</span>
        <span style="cursor:pointer; color:#dc2626; font-weight:bold;" onclick="deleteSectionByIndex(${idx})">×</span>
      </span>
    `).join('');
  }
}

function addNewStage() {
  const input = document.getElementById('new-stage-name-input');
  const val = input.value.trim();
  if (!val) return alert('يرجى كتابة اسم المرحلة الجديدة');
  if (schoolStages.includes(val)) return alert('هذه المرحلة موجودة مسبقاً');
  schoolStages.push(val);
  input.value = '';
  saveStagesAndSectionsToStorage();
  showStagesOverview();
}

function editStageName(idx, event) {
  if (event) event.stopPropagation();
  const oldName = schoolStages[idx];
  const newName = prompt('تعديل اسم المرحلة:', oldName);
  if (!newName || !newName.trim() || newName.trim() === oldName) return;
  const clean = newName.trim();
  if (schoolStages.includes(clean)) return alert('يوجد مرحلة بهذا الاسم مسبقاً');

  schoolStages[idx] = clean;
  allStudents.forEach(s => { if (s.stage === oldName) s.stage = clean; });
  allSubjects.forEach(sub => { if (sub.stage_name === oldName) sub.stage_name = clean; });
  saveToLocalFallback();
  saveStagesAndSectionsToStorage();
  renderAllViews();
}

function deleteStageByIndex(idx, event) {
  if (event) event.stopPropagation();
  const target = schoolStages[idx];
  const count = allStudents.filter(s => s.stage === target).length;
  if (count > 0) return alert(`⚠️ لا يمكن حذف مرحلة (${target}) لأنها تحتوي على (${count}) طالب.`);
  if (!confirm(`هل أنت متأكد من حذف مرحلة (${target})؟`)) return;
  schoolStages.splice(idx, 1);
  saveStagesAndSectionsToStorage();
  showStagesOverview();
}

function addNewSection() {
  const input = document.getElementById('new-section-name-input');
  const val = input.value.trim();
  if (!val) return alert('يرجى كتابة رمز أو اسم الشعبة');
  if (schoolSections.includes(val)) return alert('هذه الشعبة موجودة مسبقاً');
  schoolSections.push(val);
  input.value = '';
  saveStagesAndSectionsToStorage();
  renderAllViews();
}

function editSectionName(idx, event) {
  if (event) event.stopPropagation();
  const oldSec = schoolSections[idx];
  const newSec = prompt('تعديل رمز الشعبة:', oldSec);
  if (!newSec || !newSec.trim() || newSec.trim() === oldSec) return;
  const clean = newSec.trim();
  if (schoolSections.includes(clean)) return alert('توجد شعبة بهذا الاسم مسبقاً');
  schoolSections[idx] = clean;
  allStudents.forEach(s => { if (s.section === oldSec) s.section = clean; });
  saveToLocalFallback();
  saveStagesAndSectionsToStorage();
  renderAllViews();
}

function deleteSectionByIndex(idx, event) {
  if (event) event.stopPropagation();
  if (schoolSections.length <= 1) return alert('يجب بقاء شعبة واحدة على الأقل');
  const target = schoolSections[idx];
  const count = allStudents.filter(s => s.section === target).length;
  if (count > 0) return alert(`⚠️ لا يمكن حذف شعبة (${target}) لأن هناك (${count}) طالب فيها.`);
  if (!confirm(`هل أنت متأكد من حذف شعبة (${target})؟`)) return;
  schoolSections.splice(idx, 1);
  saveStagesAndSectionsToStorage();
  renderAllViews();
}

function showStagesOverview() {
  selectedAuditStage = null;
  selectedAuditSection = null;
  const stagesGrid = document.getElementById('stages-cards-grid');
  const sectionsGrid = document.getElementById('stage-sections-grid');
  const studentsView = document.getElementById('section-students-view');
  const breadcrumb = document.getElementById('sections-breadcrumb');

  stagesGrid.style.display = 'grid';
  sectionsGrid.style.display = 'none';
  studentsView.style.display = 'none';
  breadcrumb.innerHTML = `<span class="stat-badge" style="background:#1e293b;">إجمالي طلاب المدرسة: ${allStudents.length} طالب — عدد المراحل: ${schoolStages.length}</span>`;
  stagesGrid.innerHTML = '';

  schoolStages.forEach((stg, idx) => {
    const stageStudents = allStudents.filter(s => s.stage === stg);
    let secLines = '';
    schoolSections.forEach(sec => {
      const count = stageStudents.filter(s => s.section === sec).length;
      secLines += `<div style="display:flex; justify-content:space-between; padding:3px 0; border-bottom:1px dashed #e2e8f0; font-size:13px;">
        <span>شعبة (${sec}):</span>
        <strong style="color:${count > 0 ? '#1d4ed8' : '#94a3b8'};">${count} طالب</strong>
      </div>`;
    });

    stagesGrid.innerHTML += `
      <div class="card-box" onclick="openStageSections('${stg}')" style="cursor:pointer; border:2px solid #cbd5e1; margin-bottom:0;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; gap:4px;">
          <h3 style="color:#1e3a8a; font-size:15px;">🏫 ${stg}</h3>
          <div class="no-print" style="display:flex; gap:4px;">
            <button type="button" class="btn btn-warning" style="padding:2px 6px; font-size:11px;" onclick="editStageName(${idx}, event)">✏️</button>
            <button type="button" class="btn btn-danger" style="padding:2px 6px; font-size:11px;" onclick="deleteStageByIndex(${idx}, event)">🗑️</button>
          </div>
        </div>
        <div style="background:#eff6ff; color:#1d4ed8; padding:4px 8px; border-radius:6px; font-size:12px; font-weight:bold; margin-bottom:8px; text-align:center;">
          الشعب (${schoolSections.length}) • الإجمالي: ${stageStudents.length} طالب
        </div>
        ${secLines}
        <div style="text-align:center; margin-top:10px; font-size:12px; color:#2563eb; font-weight:bold;">اضغط لفتح شعب المرحلة ⬅️</div>
      </div>
    `;
  });
}

function openStageSections(stageName) {
  selectedAuditStage = stageName;
  selectedAuditSection = null;
  document.getElementById('stages-cards-grid').style.display = 'none';
  const sectionsGrid = document.getElementById('stage-sections-grid');
  sectionsGrid.style.display = 'grid';
  document.getElementById('section-students-view').style.display = 'none';

  const stageStudents = allStudents.filter(s => s.stage === stageName);
  document.getElementById('sections-breadcrumb').innerHTML = `
    <span class="stat-badge" style="background:#1e293b;">${stageName} (الإجمالي: ${stageStudents.length} طالب)</span>
    <button type="button" class="btn btn-dark" onclick="showStagesOverview()">🔙 العودة لكل المراحل (Esc)</button>
  `;
  sectionsGrid.innerHTML = '';

  schoolSections.forEach((sec, idx) => {
    const count = stageStudents.filter(s => s.section === sec).length;
    sectionsGrid.innerHTML += `
      <div class="card-box" onclick="openSectionStudents('${stageName}', '${sec}')" style="cursor:pointer; text-align:center; border:2px solid #93c5fd; margin-bottom:0;">
        <div class="no-print" style="display:flex; justify-content:flex-end; gap:4px; margin-bottom:4px;">
          <button type="button" class="btn btn-warning" style="padding:2px 6px; font-size:11px;" onclick="editSectionName(${idx}, event)">✏️</button>
          <button type="button" class="btn btn-danger" style="padding:2px 6px; font-size:11px;" onclick="deleteSectionByIndex(${idx}, event)">🗑️</button>
        </div>
        <h2 style="color:#1d4ed8; margin-bottom:8px;">شعبة (${sec})</h2>
        <div style="font-size:22px; font-weight:bold; color:#0f172a; margin-bottom:6px;">${count} طالب</div>
        <small style="color:#2563eb; font-weight:bold;">اضغط لعرض الطلاب ونقلهم ⬅️</small>
      </div>
    `;
  });
}

function openSectionStudents(stageName, sectionName) {
  selectedAuditStage = stageName;
  selectedAuditSection = sectionName;
  document.getElementById('stages-cards-grid').style.display = 'none';
  document.getElementById('stage-sections-grid').style.display = 'none';
  document.getElementById('section-students-view').style.display = 'block';

  const list = allStudents.filter(s => s.stage === stageName && s.section === sectionName);
  document.getElementById('sections-breadcrumb').innerHTML = `
    <span class="stat-badge" style="background:#1e293b;">${stageName} — شعبة (${sectionName}) | العدد: ${list.length} طالب</span>
    <div style="display:flex; gap:6px;">
      <button type="button" class="btn btn-blue" onclick="openStageSections('${stageName}')">🔙 شعب ${stageName} (Esc)</button>
      <button type="button" class="btn btn-dark" onclick="showStagesOverview()">🏠 كل المراحل</button>
    </div>
  `;
  renderAuditRows(list);
}

function searchInAuditView() {
  const q = document.getElementById('audit-student-name').value.trim();
  if (!q) return showStagesOverview();
  document.getElementById('stages-cards-grid').style.display = 'none';
  document.getElementById('stage-sections-grid').style.display = 'none';
  document.getElementById('section-students-view').style.display = 'block';
  const matches = allStudents.filter(s => s.full_name.includes(q));
  document.getElementById('sections-breadcrumb').innerHTML = `
    <span class="stat-badge" style="background:#1e293b;">نتائج البحث: (${matches.length}) طالب</span>
    <button type="button" class="btn btn-dark" onclick="document.getElementById('audit-student-name').value=''; showStagesOverview()">🔙 إلغاء</button>
  `;
  renderAuditRows(matches);
}

function renderAuditRows(studentsList) {
  const tbody = document.getElementById('audit-tbody');
  tbody.innerHTML = '';
  if (studentsList.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:#64748b;">لا يوجد طلاب مسجلون هنا.</td></tr>`;
    return;
  }
  studentsList.forEach(st => {
    const gradesText = st.grades && Object.keys(st.grades).length > 0
      ? Object.entries(st.grades).map(([k, v]) => `<strong>${k}:</strong> ${v}`).join(' | ')
      : 'لا توجد درجات';
    const resObj = getStudentOverallResult(st);
    const secOptions = schoolSections.map(sec => `<option value="${sec}" ${st.section === sec ? 'disabled' : ''}>شعبة ${sec}</option>`).join('');

    tbody.innerHTML += `
      <tr>
        <td><span class="clickable-name" onclick="editStudentById(${st.id})">${st.full_name}</span></td>
        <td>${st.stage} - شعبة ${st.section}</td>
        <td class="grade-col">${gradesText}</td>
        <td class="grade-col"><span style="color:${resObj.badgeColor}; font-weight:bold;">${resObj.statusText} (${resObj.avg}%)</span></td>
        <td>${st.status || 'مستمر بالدراسة'} <br><small style="color:#475569;">السلوك: ${st.behavior || 'لم يُقيّم'}</small></td>
        <td class="no-print">
          <select onchange="transferStudentSection(${st.id}, this.value)" style="padding:4px 6px; font-size:12px;">
            <option value="">نقل إلى شعبة...</option>
            ${secOptions}
          </select>
        </td>
      </tr>
    `;
  });
}

async function transferStudentSection(studentId, newSection) {
  if (!newSection) return;
  const st = allStudents.find(s => s.id == studentId);
  if (!st) return;
  if (!confirm(`هل تريد نقل الطالب (${st.full_name}) إلى شعبة (${newSection})؟`)) {
    renderAllViews();
    return;
  }
  st.section = newSection;
  if (supabaseClient) {
    await supabaseClient.from(STUDENTS_TABLE).update({ section: newSection }).eq('id', studentId);
    await refreshAllData();
  } else {
    saveToLocalFallback();
    renderAllViews();
  }
}
// ========================================================
// 7. إدارة الملاك والمدرسين
// ========================================================
function toggleAllStages(masterCb) {
  document.querySelectorAll('.stage-cb').forEach(cb => cb.checked = masterCb.checked);
  toggleSections();
}

function toggleAllSections(masterCb) {
  document.querySelectorAll('.section-cb').forEach(cb => cb.checked = masterCb.checked);
}

function syncAllSectionsCheckbox() {
  const allSecCbs = Array.from(document.querySelectorAll('.section-cb'));
  const allSecMaster = document.getElementById('select-all-sections');
  if (allSecMaster) allSecMaster.checked = allSecCbs.length > 0 && allSecCbs.every(c => c.checked);
}

function toggleSections() {
  const allStageCbs = Array.from(document.querySelectorAll('.stage-cb'));
  const checked = allStageCbs.filter(c => c.checked);
  const allStagesMaster = document.getElementById('select-all-stages');
  if (allStagesMaster) allStagesMaster.checked = allStageCbs.length > 0 && checked.length === allStageCbs.length;

  const container = document.getElementById('sections-container');
  container.style.display = checked.length > 0 ? 'block' : 'none';
  if (checked.length === 0) {
    document.querySelectorAll('.section-cb').forEach(c => c.checked = false);
    const allSecMaster = document.getElementById('select-all-sections');
    if (allSecMaster) allSecMaster.checked = false;
  }
}

function getSelectedStagesAndSections() {
  const allStageCbs = Array.from(document.querySelectorAll('.stage-cb'));
  const allSecCbs = Array.from(document.querySelectorAll('.section-cb'));
  const stages = allStageCbs.filter(c => c.checked).map(c => c.value);
  const sections = allSecCbs.filter(c => c.checked).map(c => c.value);

  if (stages.length === 0) return 'غير محدد';
  const stageText = (stages.length === allStageCbs.length) ? 'جميع المراحل' : stages.join('، ');
  let secText = '';
  if (sections.length > 0) {
    secText = (sections.length === allSecCbs.length) ? ' / شعبة (جميع الشعب)' : ` / شعبة (${sections.join('، ')})`;
  }
  return `${stageText}${secText}`;
}

function setCheckboxesFromSavedText(text) {
  document.querySelectorAll('.stage-cb, .section-cb').forEach(c => c.checked = false);
  const allStagesMaster = document.getElementById('select-all-stages');
  const allSecMaster = document.getElementById('select-all-sections');
  if (allStagesMaster) allStagesMaster.checked = false;
  if (allSecMaster) allSecMaster.checked = false;

  if (!text || text === 'غير محدد') return toggleSections();

  const [stagesPart, secPart] = text.split(' / شعبة ');
  if (stagesPart && stagesPart.includes('جميع المراحل')) {
    document.querySelectorAll('.stage-cb').forEach(c => c.checked = true);
  } else {
    const savedStages = (stagesPart || '').split('، ').map(s => s.trim());
    document.querySelectorAll('.stage-cb').forEach(c => { if (savedStages.includes(c.value)) c.checked = true; });
  }

  toggleSections();

  if (secPart && secPart.includes('جميع الشعب')) {
    document.querySelectorAll('.section-cb').forEach(c => c.checked = true);
  } else {
    const savedSecs = (secPart || '').replace(/[()]/g, '').split('، ').map(s => s.trim());
    document.querySelectorAll('.section-cb').forEach(c => { if (savedSecs.includes(c.value)) c.checked = true; });
  }
  syncAllSectionsCheckbox();
}

async function saveTeacher() {
  const id = document.getElementById('teacher-id').value;
  const preview = document.getElementById('teacher-photo-preview');
  const payload = {
    name: document.getElementById('teacher-name').value.trim(),
    gender: document.getElementById('teacher-gender').value,
    specialty: document.getElementById('teacher-specialty').value.trim(),
    subject: document.getElementById('teacher-subject').value.trim(),
    lessons_count: parseInt(document.getElementById('teacher-lessons').value) || 0,
    degree: document.getElementById('teacher-degree').value.trim(),
    username: document.getElementById('teacher-user').value.trim() || `user_${Date.now()}`,
    stage_section: getSelectedStagesAndSections(),
    photo_url: preview.src
  };

  if (!payload.name) return alert('يرجى إدخال اسم المدرس');

  if (supabaseClient) {
    if (id) {
      const { error } = await supabaseClient.from(TEACHERS_TABLE).update(payload).eq('id', id);
      if (error) return alert('خطأ في التعديل: ' + error.message);
    } else {
      const { error } = await supabaseClient.from(TEACHERS_TABLE).insert([payload]);
      if (error) return alert('خطأ في الحفظ: ' + error.message);
    }
    await refreshAllData();
  } else {
    if (id) {
      const idx = allTeachers.findIndex(t => t.id == id);
      if (idx !== -1) allTeachers[idx] = { ...allTeachers[idx], ...payload };
    } else {
      allTeachers.unshift({ id: Date.now(), ...payload });
    }
    saveToLocalFallback();
    renderAllViews();
  }

  resetTeacherForm();
}

function editTeacher(id) {
  const t = allTeachers.find(x => x.id == id);
  if (!t) return;
  document.getElementById('teacher-id').value = t.id;
  document.getElementById('teacher-name').value = t.name;
  document.getElementById('teacher-gender').value = t.gender || 'ذكر';
  document.getElementById('teacher-specialty').value = t.specialty || '';
  document.getElementById('teacher-subject').value = t.subject || '';
  document.getElementById('teacher-lessons').value = t.lessons_count || 0;
  document.getElementById('teacher-degree').value = t.degree || '';
  document.getElementById('teacher-user').value = t.username || '';
  setCheckboxesFromSavedText(t.stage_section);

  const preview = document.getElementById('teacher-photo-preview');
  const hasCustom = t.photo_url && !t.photo_url.startsWith('data:image/svg+xml');
  preview.src = hasCustom ? t.photo_url : (t.gender === 'أنثى' ? AVATAR_GIRL : AVATAR_BOY);
  preview.dataset.customImage = hasCustom ? "true" : "";
}

function resetTeacherForm() {
  document.getElementById('teacher-id').value = '';
  document.getElementById('teacher-name').value = '';
  document.getElementById('teacher-specialty').value = '';
  document.getElementById('teacher-subject').value = '';
  document.getElementById('teacher-lessons').value = '0';
  document.getElementById('teacher-user').value = '';
  document.getElementById('teacher-photo-file').value = '';
  setCheckboxesFromSavedText('');
  const preview = document.getElementById('teacher-photo-preview');
  delete preview.dataset.customImage;
  updateDefaultAvatar('teacher');
  document.getElementById('teacher-name').focus();
}

async function deleteTeacher(id) {
  const t = allTeachers.find(x => x.id == id);
  if (!t) return;
  if (!confirm(`⚠️ تحذير هام: هل أنت متأكد من حذف قيد المدرس (${t.name})؟`)) return;

  if (supabaseClient) {
    await supabaseClient.from(TEACHERS_TABLE).delete().eq('id', id);
    await refreshAllData();
  } else {
    allTeachers = allTeachers.filter(x => x.id != id);
    saveToLocalFallback();
    renderAllViews();
  }
}

function renderTeachersList() {
  const q = document.getElementById('search-teacher-input').value.trim();
  const container = document.getElementById('teachers-cards-container');
  container.innerHTML = '';

  const isSupervisorOnly = currentSession.role === 'supervisor';
  const filtered = allTeachers.filter(t => {
    const matchQ = t.name.includes(q) || (t.subject || '').includes(q);
    if (!matchQ) return false;
    if (isSupervisorOnly && currentSession.subjectFilter) {
      return (t.subject || '').includes(currentSession.subjectFilter);
    }
    return true;
  });

  filtered.forEach(t => {
    const hasCustom = t.photo_url && !t.photo_url.startsWith('data:image/svg+xml');
    const avatar = hasCustom ? t.photo_url : (t.gender === 'أنثى' ? AVATAR_GIRL : AVATAR_BOY);
    const actionsHtml = isSupervisorOnly ? '' : `
      <div style="display:flex; gap:6px; margin-top:auto;">
        <button type="button" class="btn btn-blue" style="flex:1; justify-content:center;" onclick="editTeacher(${t.id})">تعديل</button>
        <button type="button" class="btn btn-danger" style="flex:1; justify-content:center;" onclick="deleteTeacher(${t.id})">حذف</button>
      </div>`;

    container.innerHTML += `
      <div class="teacher-card">
        <div style="display:flex; align-items:center; gap:10px;">
          <img src="${avatar}" style="width:55px; height:55px; border-radius:8px; object-fit:cover;">
          <div>
            <h4>${t.name}</h4>
            <small style="color:#64748b;">${t.degree || ''}</small>
          </div>
        </div>
        <p style="font-size:13px;"><strong>الاختصاص:</strong> ${t.specialty || '-'}</p>
        <p style="font-size:13px;"><strong>المادة:</strong> ${t.subject || '-'}</p>
        <p style="font-size:13px;"><strong>الحصص:</strong> ${t.lessons_count} حصة</p>
        <p style="font-size:13px; color:#1d4ed8;"><strong>المراحل والشعب:</strong> ${t.stage_section}</p>
        ${actionsHtml}
      </div>
    `;
  });
}

function filterTeachersList() { renderTeachersList(); }

// ========================================================
// 8. المواد الدراسية والجدول الأسبوعي والامتحانات
// ========================================================
function populateDropdowns() {
  const teacherSelect = document.getElementById('new-subject-teacher');
  if (teacherSelect) {
    teacherSelect.innerHTML = '';
    allTeachers.forEach(t => {
      teacherSelect.innerHTML += `<option value="${t.username}">${t.name} (${t.subject || ''})</option>`;
    });
  }

  const tfRoleSelect = document.getElementById('tf-viewer-role');
  const currentTfRole = tfRoleSelect ? tfRoleSelect.value : 'admin';
  if (tfRoleSelect) {
    tfRoleSelect.innerHTML = `<option value="admin">مدير المدرسة / الآدمن (صلاحية كاملة)</option>`;
    allTeachers.forEach(t => {
      tfRoleSelect.innerHTML += `<option value="${t.username}">المدرس: ${t.name} (مادة: ${t.subject || 'غير محددة'})</option>`;
    });
    if (currentSession.role === 'teacher') {
      tfRoleSelect.value = currentSession.userId;
    } else {
      tfRoleSelect.value = currentTfRole;
    }
  }

  const uniqueSubNames = Array.from(new Set(allSubjects.map(s => s.subject_name)));
  const subListToUse = uniqueSubNames.length > 0 ? uniqueSubNames : ['التربية الإسلامية', 'اللغة العربية', 'اللغة الإنكليزية', 'الاجتماعيات', 'الرياضيات', 'الأحياء', 'الكيمياء', 'الفيزياء'];

  ['tf-selected-subject', 'principal-auth-subject', 'sup-auth-subject'].forEach(selId => {
    const sel = document.getElementById(selId);
    if (!sel) return;
    const prev = sel.value;
    sel.innerHTML = subListToUse.map(name => `<option value="${name}">${name}</option>`).join('');
    if (prev && subListToUse.includes(prev)) sel.value = prev;
  });
}

async function addSubject() {
  const name = document.getElementById('new-subject-name').value.trim();
  const stage = document.getElementById('new-subject-stage').value;
  const weeklyLessons = parseInt(document.getElementById('new-subject-weekly-lessons').value) || 3;
  const teacherUser = document.getElementById('new-subject-teacher').value;

  if (!name) return alert('أدخل اسم المادة الدراسية');
  const newSub = {
    subject_name: name,
    stage_name: stage,
    weekly_lessons: weeklyLessons,
    teacher_username: teacherUser
  };

  if (supabaseClient) {
    await supabaseClient.from(SUBJECTS_TABLE).insert([newSub]);
    await refreshAllData();
  } else {
    allSubjects.push({ id: Date.now(), ...newSub });
    saveToLocalFallback();
    renderAllViews();
  }
  document.getElementById('new-subject-name').value = '';
  switchSubjectSubView('subjects-list');
}

async function deleteSubject(id) {
  if (!confirm('هل تريد حذف هذه المادة الدراسية؟')) return;
  if (supabaseClient) {
    await supabaseClient.from(SUBJECTS_TABLE).delete().eq('id', id);
    await refreshAllData();
  } else {
    allSubjects = allSubjects.filter(s => s.id != id);
    saveToLocalFallback();
    renderAllViews();
  }
}

function renderSubjectsSummary() {
  const tbody = document.getElementById('subjects-summary-tbody');
  const statsBar = document.getElementById('subjects-stats-bar');
  if (!tbody || !statsBar) return;

  const activeSectionsSet = new Set(allStudents.map(s => `${s.stage}-${s.section}`));
  statsBar.innerHTML = `
    <span class="stat-badge" style="background:#1e293b;">إجمالي المواد المدخلة: ${allSubjects.length} مادة</span>
    <span class="stat-badge">عدد الشعب الفعالة: ${activeSectionsSet.size} شعبة</span>
  `;

  tbody.innerHTML = '';
  allSubjects.forEach(sub => {
    const teacher = allTeachers.find(t => t.username === sub.teacher_username);
    const teacherName = teacher ? teacher.name : (sub.teacher_username || 'غير محدد');
    const stageSections = Array.from(new Set(allStudents.filter(s => s.stage === sub.stage_name).map(s => s.section)));
    const secText = stageSections.length > 0 ? `(${stageSections.length}) شعب: ${stageSections.join('، ')}` : `(${schoolSections.length}) شعب: ${schoolSections.join('، ')}`;

    tbody.innerHTML += `
      <tr>
        <td><strong>${sub.subject_name}</strong></td>
        <td>${sub.stage_name}</td>
        <td>${teacherName}</td>
        <td>${sub.weekly_lessons || 3} حصص</td>
        <td>${secText}</td>
        <td class="no-print">
          <button type="button" class="btn btn-danger" onclick="deleteSubject(${sub.id})">حذف</button>
        </td>
      </tr>
    `;
  });
}

function addHoliday() {
  const dateVal = document.getElementById('holiday-date').value;
  const nameVal = document.getElementById('holiday-name').value.trim();
  if (!dateVal || !nameVal) return alert('يرجى تحديد تاريخ العطلة واسم المناسبة');

  allHolidays.push({ date: dateVal, name: nameVal });
  localStorage.setItem('school_holidays', JSON.stringify(allHolidays));
  document.getElementById('holiday-date').value = '';
  document.getElementById('holiday-name').value = '';
  renderHolidays();
}

function removeHoliday(idx) {
  allHolidays.splice(idx, 1);
  localStorage.setItem('school_holidays', JSON.stringify(allHolidays));
  renderHolidays();
}

function renderHolidays() {
  const container = document.getElementById('holidays-list-tags');
  if (!container) return;
  container.innerHTML = '';
  allHolidays.forEach((h, idx) => {
    container.innerHTML += `
      <span style="background:#fef3c7; border:1px solid #f59e0b; color:#92400e; padding:3px 8px; border-radius:12px; font-size:12px; display:inline-flex; align-items:center; gap:5px;">
        <span dir="ltr">${h.date}</span> (${h.name})
        <b style="cursor:pointer; color:#dc2626;" onclick="removeHoliday(${idx})">×</b>
      </span>
    `;
  });
}

function generateWeeklySchedule() {
  const targetStage = document.getElementById('sched-stage').value;
  const days = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'];
  const periodsPerDay = 6;
  const teacherBusyMap = {};

  schoolStages.forEach(stg => {
    const stageSubjects = allSubjects.filter(s => s.stage_name === stg);
    if (stageSubjects.length === 0) return;

    schoolSections.forEach(sec => {
      const classKey = `${stg}-${sec}`;
      const grid = Array.from({ length: days.length }, () => Array(periodsPerDay).fill(null));

      let lessonPool = [];
      stageSubjects.forEach(sub => {
        const count = parseInt(sub.weekly_lessons) || 3;
        for (let i = 0; i < count; i++) lessonPool.push(sub);
      });

      lessonPool.forEach(sub => {
        let placed = false;
        const dayOrder = [0, 1, 2, 3, 4].sort((a, b) => {
          const countA = grid[a].filter(cell => cell && cell.subject_name === sub.subject_name).length;
          const countB = grid[b].filter(cell => cell && cell.subject_name === sub.subject_name).length;
          return countA - countB;
        });

        for (let d of dayOrder) {
          if (placed) break;
          for (let p = 0; p < periodsPerDay; p++) {
            const busyKey = `${d}-${p}-${sub.teacher_username}`;
            if (!grid[d][p] && !teacherBusyMap[busyKey]) {
              const tObj = allTeachers.find(t => t.username === sub.teacher_username);
              grid[d][p] = {
                subject_name: sub.subject_name,
                teacher_name: tObj ? tObj.name : 'مدرس المادة'
              };
              teacherBusyMap[busyKey] = classKey;
              placed = true;
              break;
            }
          }
        }
      });

      masterWeeklySchedule[classKey] = grid;
    });
  });

  localStorage.setItem('school_weekly_schedule', JSON.stringify(masterWeeklySchedule));
  renderWeeklySchedulesForStage(targetStage);
  switchSubjectSubView('weekly-schedule');
}

function renderWeeklySchedulesForStage(stage) {
  const days = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'];
  const header = document.getElementById('weekly-schedule-header');
  const container = document.getElementById('weekly-schedules-multi-container');

  const studentSecs = Array.from(new Set(allStudents.filter(s => s.stage === stage).map(s => s.section))).sort();
  const sectionsToRender = studentSecs.length > 0 ? studentSecs : schoolSections;

  header.innerHTML = `<span class="stat-badge" style="background:#1e293b;">الجداول الأسبوعية — ${stage} (${sectionsToRender.length} شعب)</span>`;
  container.innerHTML = '';

  const stageSubjects = allSubjects.filter(s => s.stage_name === stage);
  if (stageSubjects.length === 0) {
    container.innerHTML = `<div class="card-box" style="text-align:center; color:#dc2626;">يرجى إضافة المواد الدراسية لصف (${stage}) أولاً.</div>`;
    return;
  }

  sectionsToRender.forEach(sec => {
    const classKey = `${stage}-${sec}`;
    const grid = masterWeeklySchedule[classKey];
    if (!grid) return;

    let rowsHtml = '';
    days.forEach((dayName, dIdx) => {
      rowsHtml += `<tr><td><strong>${dayName}</strong></td>`;
      for (let p = 0; p < 6; p++) {
        const cell = grid[dIdx][p];
        rowsHtml += cell
          ? `<td><strong>${cell.subject_name}</strong><br><small style="color:#2563eb;">${cell.teacher_name}</small></td>`
          : `<td style="color:#94a3b8;">فراغ / نشاط</td>`;
      }
      rowsHtml += `</tr>`;
    });

    container.innerHTML += `
      <div class="card-box" style="margin-bottom: 18px; border: 2px solid #93c5fd;">
        <h3 style="color:#1e3a8a; margin-bottom:10px;">📋 جدول ${stage} — شعبة (${sec})</h3>
        <div class="table-wrapper">
          <table>
            <thead>
              <tr><th>اليوم</th><th>الدرس 1</th><th>الدرس 2</th><th>الدرس 3</th><th>الدرس 4</th><th>الدرس 5</th><th>الدرس 6</th></tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      </div>
    `;
  });
}

function generateExamSchedule() {
  const examType = document.getElementById('exam-type').value;
  const stage = document.getElementById('exam-stage').value;
  const startDateStr = document.getElementById('exam-start-date').value;
  if (!startDateStr) return alert('يرجى تحديد تاريخ بدء الامتحانات');

  const stageSubjects = allSubjects.filter(s => s.stage_name === stage);
  if (stageSubjects.length === 0) return alert('لا توجد مواد مدخلة لهذا الصف');

  const arabicDays = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  let currentDate = new Date(startDateStr);

  document.getElementById('exam-schedule-header').innerHTML = `<span class="stat-badge" style="background:#1e293b;">جدول ${examType} — ${stage}</span>`;
  const tbody = document.getElementById('exam-schedule-tbody');
  tbody.innerHTML = '';

  stageSubjects.forEach((sub, idx) => {
    while (true) {
      const dayOfWeek = currentDate.getDay();
      const isoDate = currentDate.toISOString().split('T')[0];
      const isHoliday = allHolidays.some(h => h.date === isoDate);
      if (dayOfWeek !== 5 && dayOfWeek !== 6 && !isHoliday) break;
      currentDate.setDate(currentDate.getDate() + 1);
    }

    const dayName = arabicDays[currentDate.getDay()];
    const formattedDate = currentDate.toISOString().split('T')[0];

    tbody.innerHTML += `
      <tr>
        <td>${idx + 1}</td>
        <td><strong>${dayName}</strong></td>
        <td dir="ltr" style="text-align:right;">${formattedDate}</td>
        <td><strong>${sub.subject_name}</strong></td>
        <td>${stage}</td>
        <td>يبدأ الامتحان الساعة 8:30 صباحاً</td>
      </tr>
    `;
    currentDate.setDate(currentDate.getDate() + 1);
  });

  switchSubjectSubView('exam-schedule');
}

// ========================================================
// 9. نظام حوكمة وقفل الدرجات (30 يوماً + تفويض المدير 3 أيام + تفويض المشرف)
// ========================================================
function getSubjectGovernanceState(subjectName) {
  const now = Date.now();
  const gov = gradeGovernance[subjectName] || {
    firstEntryAt: now,
    teacherPermitUntil: null,
    certifiedByPrincipal: false,
    supervisorPermitUntil: null
  };

  // الآدمن يملك صلاحية تجاوز القفل دائماً عند الضرورة
  if (currentSession.role === 'admin') {
    return { canEdit: true, reason: 'وضع الآدمن: صلاحية مفتوحة', statusLabel: 'مفتوح للآدمن', gov };
  }

  // 1. إذا صادق المدير ورحّلها للمشرف
  if (gov.certifiedByPrincipal) {
    // هل منح المشرف تفويضاً للمدير ولم ينتهِ؟
    if (gov.supervisorPermitUntil && now < gov.supervisorPermitUntil) {
      // هل منح المدير بدوره تفويض يوم واحد للمدرس؟
      if (gov.teacherPermitUntil && now < gov.teacherPermitUntil) {
        const hrsLeft = Math.ceil((gov.teacherPermitUntil - now) / (1000 * 60 * 60));
        return {
          canEdit: true,
          reason: `🔓 مفتوح بتفويض من المشرف للمدير ثم للمدرس (متبقي ${hrsLeft} ساعة للتعديل)`,
          statusLabel: `مفوض للمدرس (${hrsLeft} ساعة)`,
          gov
        };
      }
      return {
        canEdit: false,
        reason: '🔒 النتائج لدى المشرف: المشرف فوض المدير (3 أيام)، بانتظار منح المدير تفويض يوم واحد لمدرس المادة.',
        statusLabel: 'مفوض للمدير من المشرف',
        gov
      };
    }
    return {
      canEdit: false,
      reason: '🔒 تم اعتماد النتائج من المدير وترحيلها للمشرف التربوي. التعديل مغلق إلا بموافقة المشرف (3 أيام) ثم تفويض المدير للمدرس (يوم واحد).',
      statusLabel: 'معتمد لدى المشرف (مقفل)',
      gov
    };
  }

  // 2. قبل مصادقة المدير: هل لدى المدرس تفويض مؤقت (3 أيام) من المدير؟
  if (gov.teacherPermitUntil && now < gov.teacherPermitUntil) {
    const daysLeft = Math.ceil((gov.teacherPermitUntil - now) / (1000 * 60 * 60 * 24));
    return {
      canEdit: true,
      reason: `🔓 مفتوح بتفويض من مدير المدرسة (متبقي ${daysLeft} يوم من أصل 3 أيام)`,
      statusLabel: `مفوض من المدير (${daysLeft} يوم)`,
      gov
    };
  }

  // 3. المهلة الافتراضية للمدرس (30 يوماً من تاريخ أول إدخال)
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
  const elapsed = now - (gov.firstEntryAt || now);
  if (elapsed <= thirtyDaysMs) {
    const daysLeft = Math.max(1, Math.ceil((thirtyDaysMs - elapsed) / (1000 * 60 * 60 * 24)));
    return {
      canEdit: true,
      reason: `✅ ضمن المهلة الرسمية للمدرس (متبقي ${daysLeft} يوم قبل القفل التلقائي وانتقالها للمدير)`,
      statusLabel: `نشط للمدرس (${daysLeft} يوم)`,
      gov
    };
  }

  return {
    canEdit: false,
    reason: '🔒 انتهت مهلة الشهر (30 يوماً) وانتقلت الصلاحية لمدير المدرسة. اطلب تفويضاً من المدير (3 أيام) للتعديل.',
    statusLabel: 'انتهت المهلة (مقفل لدى المدير)',
    gov
  };
}

function saveGovernanceState() {
  localStorage.setItem('grade_governance', JSON.stringify(gradeGovernance));
  renderPrincipalDashboard();
  renderTeacherField();
}
// ========================================================
// 10. تبويب حقل المدرس (الجدول السنوي الموحد + قفل الإكمال للناجح + الحوكمة)
// ========================================================
function handleTfRoleChange() {
  const role = document.getElementById('tf-viewer-role').value;
  const adminSubBox = document.getElementById('tf-admin-subject-box');
  if (adminSubBox) {
    adminSubBox.style.display = (role === 'admin' && currentSession.role !== 'teacher') ? 'block' : 'none';
  }
  renderTeacherField();
}

function getActiveSubjectForTeacherField() {
  if (currentSession.role === 'teacher' && currentSession.subjectFilter) {
    return currentSession.subjectFilter;
  }
  const role = document.getElementById('tf-viewer-role').value;
  if (role !== 'admin') {
    const t = allTeachers.find(x => x.username === role);
    return t && t.subject ? t.subject : 'الاجتماعيات';
  }
  const sel = document.getElementById('tf-selected-subject');
  return sel && sel.value ? sel.value : 'الاجتماعيات';
}

function handleGradeKeyNav(event, inputEl) {
  if (event.key === 'Enter') {
    event.preventDefault();
    const allInputs = Array.from(document.querySelectorAll('#tf-gradebook-container .grade-mini-input:not([disabled])'));
    const idx = allInputs.indexOf(inputEl);
    if (idx !== -1) {
      const nextIdx = event.shiftKey ? idx - 1 : idx + 1;
      if (nextIdx >= 0 && nextIdx < allInputs.length) {
        allInputs[nextIdx].focus();
        allInputs[nextIdx].select();
      }
    }
  }
}

async function updateStudentBehavior(studentId, newBehavior) {
  const st = allStudents.find(s => s.id == studentId);
  if (!st) return;
  st.behavior = newBehavior;
  if (supabaseClient) {
    await supabaseClient.from(STUDENTS_TABLE).update({ behavior: newBehavior }).eq('id', studentId);
  } else {
    saveToLocalFallback();
  }
  renderStudentsTable();
}

async function updateIraqiGradeField(studentId, subjectName, fieldKey, val, inputEl) {
  const govState = getSubjectGovernanceState(subjectName);
  if (!govState.canEdit) {
    alert(govState.reason);
    renderTeacherField();
    return;
  }

  // تسجيل تاريخ أول إدخال لبدء عداد الـ 30 يوماً إن لم يكن مسجلاً
  if (!gradeGovernance[subjectName]) {
    gradeGovernance[subjectName] = {
      firstEntryAt: Date.now(),
      teacherPermitUntil: null,
      certifiedByPrincipal: false,
      supervisorPermitUntil: null
    };
    localStorage.setItem('grade_governance', JSON.stringify(gradeGovernance));
  }

  const st = allStudents.find(s => s.id == studentId);
  if (!st) return;

  if (!st.detailed_grades) st.detailed_grades = {};
  if (!st.detailed_grades[subjectName]) st.detailed_grades[subjectName] = {};

  st.detailed_grades[subjectName][fieldKey] = val === '' ? '' : Number(val);
  let calc = computeIraqiSubjectRecord(st.detailed_grades[subjectName]);

  // إذا أصبح الطالب ناجحاً (50 فأكثر)، نمسح أي درجة إكمال سابقة تلقائياً
  if (!calc.needs_ikmal && st.detailed_grades[subjectName].ikmal_exam !== undefined) {
    delete st.detailed_grades[subjectName].ikmal_exam;
    calc = computeIraqiSubjectRecord(st.detailed_grades[subjectName]);
  }

  // ترحيل الدرجة النهائية المعتمدة تلقائياً
  st.grades = { ...(st.grades || {}), [subjectName]: calc.effective_grade };

  // تحديث الخلايا المحسوبة وقفل/فتح خانة الإكمال في نفس الصف فوراً بدون فقدان مؤشر Tab/Enter
  const row = inputEl ? inputEl.closest('tr') : null;
  if (row) {
    const setCell = (cls, value) => {
      const cell = row.querySelector('.' + cls);
      if (cell) cell.innerText = value;
    };
    setCell('cell-m1-act', calc.m1_act_sum);
    setCell('cell-m1-final', calc.m1_final);
    setCell('cell-m2-act', calc.m2_act_sum);
    setCell('cell-m2-final', calc.m2_final);
    setCell('cell-term1-avg', calc.term1_avg);

    setCell('cell-t2-m1-act', calc.t2_m1_act_sum);
    setCell('cell-t2-m1-final', calc.t2_m1_final);
    setCell('cell-t2-m2-act', calc.t2_m2_act_sum);
    setCell('cell-t2-m2-final', calc.t2_m2_final);
    setCell('cell-term2-avg', calc.term2_avg);

    setCell('cell-saee', calc.saee);
    setCell('cell-total-sum', calc.total_sum);
    setCell('cell-final-grade', calc.final_grade);
    setCell('cell-after-ikmal', calc.needs_ikmal ? (calc.after_ikmal || '-') : '-');

    const ikmalInp = row.querySelector('.ikmal-input');
    if (ikmalInp) {
      ikmalInp.disabled = !calc.needs_ikmal;
      ikmalInp.style.background = calc.needs_ikmal ? '#ffffff' : '#e2e8f0';
      if (!calc.needs_ikmal) ikmalInp.value = '';
    }
  }

  if (supabaseClient) {
    supabaseClient.from(STUDENTS_TABLE).update({
      detailed_grades: st.detailed_grades,
      grades: st.grades
    }).eq('id', studentId).then(() => {});
  } else {
    saveToLocalFallback();
  }

  renderStudentsTable();
  renderResultsTab();
}

async function updateDailyAttendanceRecord(studentId, dateStr, statusVal, noteVal) {
  const st = allStudents.find(s => s.id == studentId);
  if (!st) return;

  if (!st.attendance_log) st.attendance_log = {};
  const existing = st.attendance_log[dateStr] || { status: 'حاضر', note: '' };
  st.attendance_log[dateStr] = {
    status: statusVal !== null ? statusVal : existing.status,
    note: noteVal !== null ? noteVal : existing.note
  };

  if (supabaseClient) {
    await supabaseClient.from(STUDENTS_TABLE).update({
      attendance_log: st.attendance_log
    }).eq('id', studentId);
  } else {
    saveToLocalFallback();
  }
}

function renderTeacherField() {
  const viewerRoleEl = document.getElementById('tf-viewer-role');
  const stageFilterEl = document.getElementById('tf-stage-filter');
  const sectionFilterEl = document.getElementById('tf-section-filter');
  const searchInputEl = document.getElementById('tf-student-search');
  const dateInputEl = document.getElementById('tf-attendance-date');
  const termSelectorEl = document.getElementById('tf-term-selector');

  if (!viewerRoleEl || !stageFilterEl || !sectionFilterEl) return;

  const viewerRole = currentSession.role === 'teacher' ? currentSession.userId : viewerRoleEl.value;
  const stageFilter = stageFilterEl.value;
  const sectionFilter = sectionFilterEl.value;
  const searchQuery = searchInputEl ? searchInputEl.value.trim() : '';
  const activeSubject = getActiveSubjectForTeacherField();
  const termMode = termSelectorEl ? termSelectorEl.value : 'full_year';
  const selectedDate = dateInputEl && dateInputEl.value ? dateInputEl.value : new Date().toISOString().split('T')[0];

  // فحص حالة قفل الدرجات لهذه المادة
  const govState = getSubjectGovernanceState(activeSubject);
  const lockBannerEl = document.getElementById('tf-lock-status-banner');
  if (lockBannerEl) {
    lockBannerEl.className = govState.canEdit ? 'unlock-banner' : 'lock-banner';
    lockBannerEl.innerText = govState.reason;
  }

  const dayNoteEl = document.getElementById('tf-day-status-note');
  if (dayNoteEl) {
    const dObj = new Date(selectedDate);
    const dayIdx = dObj.getDay();
    const holidayMatch = allHolidays.find(h => h.date === selectedDate);
    if (dayIdx === 5 || dayIdx === 6) {
      dayNoteEl.style.color = '#dc2626';
      dayNoteEl.innerText = '⚠️ تنبيه: هذا اليوم عطلة نهاية الأسبوع الرسمية (الجمعة/السبت)';
    } else if (holidayMatch) {
      dayNoteEl.style.color = '#d97706';
      dayNoteEl.innerText = `⚠️ تنبيه: هذا اليوم عطلة رسمية (${holidayMatch.name})`;
    } else {
      dayNoteEl.style.color = '#16a34a';
      dayNoteEl.innerText = '✅ يوم دوام فعلي منتظم';
    }
  }

  const scopeStudents = allStudents.filter(st => {
    const matchStage = stageFilter === 'all' || st.stage === stageFilter;
    const matchSec = sectionFilter === 'all' || st.section === sectionFilter;
    return matchStage && matchSec;
  });

  const miniTbody = document.getElementById('tf-mini-students-tbody');
  miniTbody.innerHTML = '';
  scopeStudents.forEach(st => {
    miniTbody.innerHTML += `
      <tr>
        <td style="padding: 6px 10px; font-size: 13px;"><span class="clickable-name" onclick="editStudentById(${st.id})">${st.full_name}</span></td>
        <td style="padding: 6px 10px; font-size: 12px;">${st.stage} - ${st.section}</td>
      </tr>
    `;
  });

  const resultStudents = scopeStudents.filter(st => !searchQuery || st.full_name.includes(searchQuery));

  const headerInfo = document.getElementById('tf-header-info');
  const scopeLabel = `${stageFilter === 'all' ? 'جميع المراحل' : stageFilter} | ${sectionFilter === 'all' ? 'جميع الشعب' : 'شعبة: ' + sectionFilter}`;
  headerInfo.innerHTML = `
    <span class="stat-badge" style="background:#1e293b;">سجل مادة (${activeSubject}) — النطاق: ${scopeLabel} (${resultStudents.length} طالب)</span>
    <span class="stat-badge">Tab أو Enter للتنقل السريع • دبل كليك على الرأس للتكبير</span>
  `;

  // بناء سجل الدرجات السنوي الموحد
  const gbContainer = document.getElementById('tf-gradebook-container');
  const rubric = getRubricForSubject(activeSubject);
  const rubricTotalMax = rubric.reduce((sum, item) => sum + item.max, 0);
  const rubricHeadersHtml = rubric.map(item => `
    <th style="cursor:pointer;" onclick="customizeSubjectRubric()" title="اضغط لتعديل الاسم والدرجة">${item.label}<br><span style="color:#b91c1c;">${item.max}</span></th>
  `).join('');

  const lockAttr = govState.canEdit ? '' : 'disabled';

  if (gbContainer) {
    let rows = '';
    resultStudents.forEach((st, idx) => {
      const rec = (st.detailed_grades && st.detailed_grades[activeSubject]) ? st.detailed_grades[activeSubject] : {};
      const calc = computeIraqiSubjectRecord(rec);
      const inp = (key, max, w = 42) => `<td><input type="number" min="0" max="${max}" value="${rec[key] !== undefined ? rec[key] : ''}" ${lockAttr} class="grade-mini-input" style="width:${w}px !important;" onkeydown="handleGradeKeyNav(event, this)" oninput="updateIraqiGradeField(${st.id}, '${activeSubject}', '${key}', this.value, this)"></td>`;

      const ikmalEnabled = govState.canEdit && calc.needs_ikmal;
      const ikmalCellHtml = `<td><input type="number" min="0" max="100" value="${calc.needs_ikmal && rec.ikmal_exam !== undefined ? rec.ikmal_exam : ''}" class="grade-mini-input ikmal-input" style="width:50px !important; background:${ikmalEnabled ? '#ffffff' : '#e2e8f0'};" ${ikmalEnabled ? '' : 'disabled'} title="${calc.needs_ikmal ? 'أدخل درجة الدور الثاني' : 'مقفل: الطالب ناجح من الدور الأول'}" onkeydown="handleGradeKeyNav(event, this)" oninput="updateIraqiGradeField(${st.id}, '${activeSubject}', 'ikmal_exam', this.value, this)"></td>`;

      if (termMode === 'term1') {
        rows += `
          <tr>
            <td>${idx + 1}</td>
            <td style="text-align:right; font-weight:bold; min-width:150px;"><span class="clickable-name" onclick="editStudentById(${st.id})">${st.full_name}</span></td>
            ${inp('m1_c1', rubric[0].max)}
            ${inp('m1_ext', rubric[1].max)}
            ${inp('m1_beh', rubric[2].max)}
            <td class="calc-cell cell-m1-act">${calc.m1_act_sum}</td>
            ${inp('m1_writ', 100)}
            <td class="final-month-cell cell-m1-final">${calc.m1_final}</td>

            ${inp('m2_c1', rubric[0].max)}
            ${inp('m2_ext', rubric[1].max)}
            ${inp('m2_beh', rubric[2].max)}
            <td class="calc-cell cell-m2-act">${calc.m2_act_sum}</td>
            ${inp('m2_writ', 100)}
            <td class="final-month-cell cell-m2-final">${calc.m2_final}</td>

            <td class="calc-cell cell-term1-avg">${calc.term1_avg}</td>
            ${inp('midyear', 100, 50)}
          </tr>
        `;
      } else if (termMode === 'term2') {
        rows += `
          <tr>
            <td>${idx + 1}</td>
            <td style="text-align:right; font-weight:bold; min-width:150px;"><span class="clickable-name" onclick="editStudentById(${st.id})">${st.full_name}</span></td>
            ${inp('t2_m1_c1', rubric[0].max)}
            ${inp('t2_m1_ext', rubric[1].max)}
            ${inp('t2_m1_beh', rubric[2].max)}
            <td class="calc-cell cell-t2-m1-act">${calc.t2_m1_act_sum}</td>
            ${inp('t2_m1_writ', 100)}
            <td class="final-month-cell cell-t2-m1-final">${calc.t2_m1_final}</td>

            ${inp('t2_m2_c1', rubric[0].max)}
            ${inp('t2_m2_ext', rubric[1].max)}
            ${inp('t2_m2_beh', rubric[2].max)}
            <td class="calc-cell cell-t2-m2-act">${calc.t2_m2_act_sum}</td>
            ${inp('t2_m2_writ', 100)}
            <td class="final-month-cell cell-t2-m2-final">${calc.t2_m2_final}</td>

            <td class="calc-cell cell-term2-avg">${calc.term2_avg}</td>
            <td class="final-month-cell cell-saee">${calc.saee}</td>
            ${inp('final_exam', 100, 50)}
            <td class="calc-cell cell-total-sum">${calc.total_sum}</td>
            <td class="calc-cell cell-final-grade">${calc.final_grade}</td>
            ${ikmalCellHtml}
            <td class="final-month-cell cell-after-ikmal">${calc.needs_ikmal ? (calc.after_ikmal || '-') : '-'}</td>
          </tr>
        `;
      } else {
        rows += `
          <tr>
            <td>${idx + 1}</td>
            <td style="text-align:right; font-weight:bold; min-width:150px; position:sticky; right:0; background:#fff; z-index:1;"><span class="clickable-name" onclick="editStudentById(${st.id})">${st.full_name}</span></td>
            
            ${inp('m1_c1', rubric[0].max)}
            ${inp('m1_ext', rubric[1].max)}
            ${inp('m1_beh', rubric[2].max)}
            <td class="calc-cell cell-m1-act">${calc.m1_act_sum}</td>
            ${inp('m1_writ', 100)}
            <td class="final-month-cell cell-m1-final">${calc.m1_final}</td>

            ${inp('m2_c1', rubric[0].max)}
            ${inp('m2_ext', rubric[1].max)}
            ${inp('m2_beh', rubric[2].max)}
            <td class="calc-cell cell-m2-act">${calc.m2_act_sum}</td>
            ${inp('m2_writ', 100)}
            <td class="final-month-cell cell-m2-final">${calc.m2_final}</td>

            <td class="calc-cell cell-term1-avg">${calc.term1_avg}</td>

            <td style="background:#fef9c3;"><input type="number" min="0" max="100" value="${rec.midyear !== undefined ? rec.midyear : ''}" ${lockAttr} class="grade-mini-input" style="width:50px !important; font-weight:bold;" onkeydown="handleGradeKeyNav(event, this)" oninput="updateIraqiGradeField(${st.id}, '${activeSubject}', 'midyear', this.value, this)"></td>

            ${inp('t2_m1_c1', rubric[0].max)}
            ${inp('t2_m1_ext', rubric[1].max)}
            ${inp('t2_m1_beh', rubric[2].max)}
            <td class="calc-cell cell-t2-m1-act">${calc.t2_m1_act_sum}</td>
            ${inp('t2_m1_writ', 100)}
            <td class="final-month-cell cell-t2-m1-final">${calc.t2_m1_final}</td>

            ${inp('t2_m2_c1', rubric[0].max)}
            ${inp('t2_m2_ext', rubric[1].max)}
            ${inp('t2_m2_beh', rubric[2].max)}
            <td class="calc-cell cell-t2-m2-act">${calc.t2_m2_act_sum}</td>
            ${inp('t2_m2_writ', 100)}
            <td class="final-month-cell cell-t2-m2-final">${calc.t2_m2_final}</td>

            <td class="calc-cell cell-term2-avg">${calc.term2_avg}</td>

            <td class="final-month-cell cell-saee">${calc.saee}</td>
            ${inp('final_exam', 100, 50)}
            <td class="calc-cell cell-total-sum">${calc.total_sum}</td>
            <td class="calc-cell cell-final-grade" style="font-size:14px;">${calc.final_grade}</td>
            ${ikmalCellHtml}
            <td class="final-month-cell cell-after-ikmal" style="font-size:14px;">${calc.needs_ikmal ? (calc.after_ikmal || '-') : '-'}</td>
          </tr>
        `;
      }
    });

    if (termMode === 'term1') {
      gbContainer.innerHTML = `
        <table class="iraqi-table" style="min-width: 980px;">
          <thead>
            <tr>
              <th rowspan="2">ت</th>
              <th rowspan="2">اسم الطالب الثلاثي</th>
              <th colspan="6">الشهر الأول (الفصل الأول)</th>
              <th colspan="6">الشهر الثاني (الفصل الأول)</th>
              <th rowspan="2">معدل ف1<br>100</th>
              <th rowspan="2">امتحان<br>نصف السنة</th>
            </tr>
            <tr>
              ${rubricHeadersHtml}<th>المجموع<br>${rubricTotalMax}</th><th>التحريري<br>100</th><th>النهائية<br>100</th>
              ${rubricHeadersHtml}<th>المجموع<br>${rubricTotalMax}</th><th>التحريري<br>100</th><th>النهائية<br>100</th>
            </tr>
          </thead>
          <tbody>${rows || '<tr><td colspan="16">لا يوجد طلاب في النطاق المحدد</td></tr>'}</tbody>
        </table>
      `;
    } else if (termMode === 'term2') {
      gbContainer.innerHTML = `
        <table class="iraqi-table" style="min-width: 1100px;">
          <thead>
            <tr>
              <th rowspan="2">ت</th>
              <th rowspan="2">اسم الطالب الثلاثي</th>
              <th colspan="6">الشهر الأول (الفصل الثاني)</th>
              <th colspan="6">الشهر الثاني (الفصل الثاني)</th>
              <th rowspan="2">معدل ف2<br>100</th>
              <th rowspan="2">السعي السنوي<br>100</th>
              <th rowspan="2">امتحان<br>أخير السنة</th>
              <th rowspan="2">المجموع</th>
              <th rowspan="2">النهائية<br>100</th>
              <th rowspan="2">الإكمال<br>(د2)</th>
              <th rowspan="2">بعد الإكمال<br>100</th>
            </tr>
            <tr>
              ${rubricHeadersHtml}<th>المجموع<br>${rubricTotalMax}</th><th>التحريري<br>100</th><th>النهائية<br>100</th>
              ${rubricHeadersHtml}<th>المجموع<br>${rubricTotalMax}</th><th>التحريري<br>100</th><th>النهائية<br>100</th>
            </tr>
          </thead>
          <tbody>${rows || '<tr><td colspan="21">لا يوجد طلاب في النطاق المحدد</td></tr>'}</tbody>
        </table>
      `;
    } else {
      gbContainer.innerHTML = `
        <table class="iraqi-table" style="min-width: 1850px;">
          <thead>
            <tr>
              <th rowspan="3">ت</th>
              <th rowspan="3" style="position:sticky; right:0; z-index:2;">اسم الطالب الثلاثي</th>
              <th colspan="13" style="background:#bae6fd !important;">الفصل الأول (ما قبل نصف السنة)</th>
              <th rowspan="3" style="background:#fde047 !important;">امتحان<br>نصف السنة<br>(100)</th>
              <th colspan="13" style="background:#bbf7d0 !important;">الفصل الثاني (ما بعد نصف السنة)</th>
              <th colspan="6" style="background:#fed7aa !important;">النتائج الختامية وامتحان أخير السنة</th>
            </tr>
            <tr>
              <th colspan="6">الشهر الأول</th>
              <th colspan="6">الشهر الثاني</th>
              <th rowspan="2">معدل<br>ف1</th>

              <th colspan="6">الشهر الأول</th>
              <th colspan="6">الشهر الثاني</th>
              <th rowspan="2">معدل<br>ف2</th>

              <th rowspan="2">السعي<br>السنوي</th>
              <th rowspan="2">امتحان<br>أخير السنة</th>
              <th rowspan="2">المجموع<br>الكلي</th>
              <th rowspan="2">الدرجة<br>النهائية</th>
              <th rowspan="2">درجة<br>الإكمال</th>
              <th rowspan="2">بعد<br>الإكمال</th>
            </tr>
            <tr>
              ${rubricHeadersHtml}<th>المجموع<br>${rubricTotalMax}</th><th>التحريري<br>100</th><th>النهائية<br>100</th>
              ${rubricHeadersHtml}<th>المجموع<br>${rubricTotalMax}</th><th>التحريري<br>100</th><th>النهائية<br>100</th>

              ${rubricHeadersHtml}<th>المجموع<br>${rubricTotalMax}</th><th>التحريري<br>100</th><th>النهائية<br>100</th>
              ${rubricHeadersHtml}<th>المجموع<br>${rubricTotalMax}</th><th>التحريري<br>100</th><th>النهائية<br>100</th>
            </tr>
          </thead>
          <tbody>${rows || '<tr><td colspan="35">لا يوجد طلاب في النطاق المحدد</td></tr>'}</tbody>
        </table>
      `;
    }
  }

  // 2. جدول النظرة العامة والسلوك
  const colHeader = document.getElementById('tf-grades-col-header');
  if (colHeader) colHeader.innerText = viewerRole === 'admin' ? 'جميع درجات الطالب' : `درجة مادة (${activeSubject})`;

  const resultsTbody = document.getElementById('tf-results-tbody');
  resultsTbody.innerHTML = '';
  const behaviors = ['لم يُقيّم بعد', 'ممتاز', 'جيد جداً', 'جيد', 'وسط', 'مقبول', 'سيء', 'أخرى'];

  resultStudents.forEach(st => {
    const hasCustom = st.photo_url && !st.photo_url.startsWith('data:image/svg+xml');
    const avatar = hasCustom ? st.photo_url : (st.gender === 'أنثى' ? AVATAR_GIRL : AVATAR_BOY);
    let gradesDisplay = '';

    if (viewerRole === 'admin') {
      gradesDisplay = (st.grades && Object.keys(st.grades).length > 0)
        ? Object.entries(st.grades).map(([k, v]) => `<strong>${k}:</strong> ${v}`).join(' | ')
        : 'لا توجد درجات مسجلة';
    } else {
      if (st.grades && st.grades[activeSubject] !== undefined) {
        gradesDisplay = `<strong style="color:#16a34a; font-size:15px;">${st.grades[activeSubject]}</strong>`;
      } else {
        gradesDisplay = '<span style="color:#64748b;">لا توجد درجة</span>';
      }
    }

    const currentBehavior = st.behavior || 'لم يُقيّم بعد';
    const behaviorOptions = behaviors.map(b => `<option value="${b}" ${currentBehavior === b ? 'selected' : ''}>${b}</option>`).join('');

    resultsTbody.innerHTML += `
      <tr>
        <td><img src="${avatar}" style="width:40px; height:40px; border-radius:50%; object-fit:cover;"></td>
        <td><span class="clickable-name" onclick="editStudentById(${st.id})">${st.full_name}</span></td>
        <td>${st.stage}</td>
        <td>${st.section}</td>
        <td class="grade-col">${gradesDisplay}</td>
        <td>
          <select onchange="updateStudentBehavior(${st.id}, this.value)" style="padding: 4px 8px; font-weight: bold;">
            ${behaviorOptions}
          </select>
        </td>
      </tr>
    `;
  });

  // 3. سجل الحضور اليومي
  const attTbody = document.getElementById('tf-attendance-tbody');
  if (attTbody) {
    attTbody.innerHTML = '';
    resultStudents.forEach(st => {
      const logEntry = (st.attendance_log && st.attendance_log[selectedDate])
        ? st.attendance_log[selectedDate]
        : { status: 'حاضر', note: '' };

      attTbody.innerHTML += `
        <tr>
          <td><span class="clickable-name" onclick="editStudentById(${st.id})">${st.full_name}</span></td>
          <td>${st.stage} - ${st.section}</td>
          <td dir="ltr" style="text-align:right;"><strong>${selectedDate}</strong></td>
          <td>
            <select style="padding: 4px 8px; font-weight: bold;" onchange="updateDailyAttendanceRecord(${st.id}, '${selectedDate}', this.value, null)">
              <option value="حاضر" ${logEntry.status === 'حاضر' ? 'selected' : ''}>✅ حاضر</option>
              <option value="غائب" ${logEntry.status === 'غائب' ? 'selected' : ''}>❌ غائب</option>
              <option value="مجاز" ${logEntry.status === 'مجاز' ? 'selected' : ''}>📝 مجاز</option>
            </select>
          </td>
          <td>
            <input type="text" value="${logEntry.note || ''}" placeholder="ملاحظة للطالب في هذا اليوم..." style="width: 100%;" onchange="updateDailyAttendanceRecord(${st.id}, '${selectedDate}', null, this.value)">
          </td>
        </tr>
      `;
    });
  }
}

// ========================================================
// 11. تبويب النتائج + بطاقة الدرجات النهائية الرسمية
// ========================================================
function renderResultsTab() {
  const nameFilter = document.getElementById('res-search-name') ? document.getElementById('res-search-name').value.trim() : '';
  const stageFilter = document.getElementById('res-stage-filter') ? document.getElementById('res-stage-filter').value : 'all';
  const sectionFilter = document.getElementById('res-section-filter') ? document.getElementById('res-section-filter').value : 'all';
  const statusFilter = document.getElementById('res-status-filter') ? document.getElementById('res-status-filter').value : 'all';

  const tbody = document.getElementById('final-results-tbody');
  const summaryBox = document.getElementById('results-summary-content');
  if (!tbody || !summaryBox) return;

  let passedCount = 0;
  let ikmalCount = 0;
  let failedCount = 0;

  const filtered = allStudents.filter(st => {
    const matchName = !nameFilter || st.full_name.includes(nameFilter) || (st.reg_number || '').includes(nameFilter);
    const matchStage = stageFilter === 'all' || st.stage === stageFilter;
    const matchSec = sectionFilter === 'all' || st.section === sectionFilter;
    if (!matchName || !matchStage || !matchSec) return false;

    const res = getStudentOverallResult(st);
    if (res.statusText.startsWith('ناجح')) passedCount++;
    else if (res.statusText.startsWith('مكمل')) ikmalCount++;
    else if (res.statusText.startsWith('راسب')) failedCount++;

    if (statusFilter === 'ناجح') return res.statusText.startsWith('ناجح');
    if (statusFilter === 'مكمل') return res.statusText.startsWith('مكمل');
    if (statusFilter === 'راسب') return res.statusText.startsWith('راسب');
    return true;
  });

  const totalEvaluated = passedCount + ikmalCount + failedCount;
  const passRate = totalEvaluated > 0 ? ((passedCount / totalEvaluated) * 100).toFixed(1) : 0;

  summaryBox.innerHTML = `
    <div style="display:flex; justify-content:space-between; padding:4px 0; border-bottom:1px solid #cbd5e1;">
      <span>إجمالي الطلاب في النطاق:</span><strong>${filtered.length} طالب</strong>
    </div>
    <div style="display:flex; justify-content:space-between; padding:4px 0; border-bottom:1px solid #cbd5e1; color:#16a34a;">
      <span>✅ الناجحون (الدور الأول):</span><strong>${passedCount} طالب</strong>
    </div>
    <div style="display:flex; justify-content:space-between; padding:4px 0; border-bottom:1px solid #cbd5e1; color:#d97706;">
      <span>⚠️ المكملون:</span><strong>${ikmalCount} طالب</strong>
    </div>
    <div style="display:flex; justify-content:space-between; padding:4px 0; border-bottom:1px solid #cbd5e1; color:#dc2626;">
      <span>❌ الراسبون:</span><strong>${failedCount} طالب</strong>
    </div>
    <div style="display:flex; justify-content:space-between; padding:6px 0; font-size:15px; color:#1e3a8a;">
      <span>📈 نسبة النجاح العامة:</span><strong>${passRate}%</strong>
    </div>
  `;

  tbody.innerHTML = '';
  filtered.forEach(st => {
    const res = getStudentOverallResult(st);
    tbody.innerHTML += `
      <tr>
        <td><strong>${st.reg_number || '-'}</strong></td>
        <td><strong>${st.full_name}</strong></td>
        <td>${st.stage} - شعبة (${st.section})</td>
        <td class="grade-col"><strong>${res.total}</strong></td>
        <td class="grade-col"><strong>${res.avg}%</strong></td>
        <td><span style="color:${res.badgeColor}; font-weight:bold;">${res.statusText}</span></td>
        <td class="no-print">
          <button type="button" class="btn btn-primary" onclick="openOfficialReportCard(${st.id})">🪪 عرض وطباعة البطاقة الرسمية</button>
        </td>
      </tr>
    `;
  });
}

function openOfficialReportCard(studentId) {
  const st = allStudents.find(s => s.id == studentId);
  if (!st) return;

  const schoolName = (document.getElementById('school-name-display').innerText || '').replace('🏫 ', '').trim();
  const principalName = localStorage.getItem('principal_name') || 'مدير المدرسة';
  const currentYear = new Date().getFullYear();

  const stageSubjectNames = allSubjects.filter(s => s.stage_name === st.stage).map(s => s.subject_name);
  const recordedSubjectNames = Object.keys(st.detailed_grades || {});
  const gradeSubjectNames = Object.keys(st.grades || {});
  const allDisplaySubjects = Array.from(new Set([...stageSubjectNames, ...recordedSubjectNames, ...gradeSubjectNames]));

  if (allDisplaySubjects.length === 0) {
    allDisplaySubjects.push('التربية الإسلامية', 'اللغة العربية', 'اللغة الإنكليزية', 'الاجتماعيات', 'الرياضيات', 'الأحياء', 'الكيمياء', 'الفيزياء', 'الحاسوب');
  }

  let rowsHtml = '';
  let grandTotal = 0;
  let failedD1 = [];
  let failedD2 = [];

  allDisplaySubjects.forEach(subName => {
    const rec = (st.detailed_grades && st.detailed_grades[subName]) ? st.detailed_grades[subName] : {};
    const calc = computeIraqiSubjectRecord(rec);
    const fallbackGrade = (st.grades && st.grades[subName] !== undefined) ? Number(st.grades[subName]) : 0;

    const finalD1 = calc.final_grade || fallbackGrade;
    const afterIkmal = calc.needs_ikmal && calc.after_ikmal ? calc.after_ikmal : '';
    const effective = afterIkmal ? Number(afterIkmal) : finalD1;

    if (effective > 0) grandTotal += effective;
    if (finalD1 > 0 && finalD1 < 50) failedD1.push(subName);
    if (effective > 0 && effective < 50) failedD2.push(subName);

    rowsHtml += `
      <tr>
        <td style="font-weight:bold; background:#fef9c3;">${subName}</td>
        <td>${calc.term1_avg || '-'}</td>
        <td>${calc.midyear || '-'}</td>
        <td>${calc.term2_avg || '-'}</td>
        <td style="font-weight:bold;">${calc.saee || '-'}</td>
        <td>${calc.final_exam || '-'}</td>
        <td style="font-weight:bold; color:#1d4ed8;">${finalD1 || '-'}</td>
        <td>${calc.needs_ikmal ? (calc.ikmal_exam || '-') : '-'}</td>
        <td style="font-weight:bold; color:#15803d;">${afterIkmal || '-'}</td>
      </tr>
    `;
  });

  const isPassedD1 = failedD1.length === 0;
  const d1ResultText = isPassedD1 ? 'ناجح (الدور الأول)' : (failedD1.length <= 2 ? `مكمل بـ (${failedD1.join('، ')})` : 'راسب');
  const d2ResultText = failedD2.length === 0 ? 'ناجح (الدور الثاني)' : 'راسب';

  const resultSummaryHtml = isPassedD1
    ? `<div style="margin-top:14px; border:1px solid #1e3a8a; padding:10px; border-radius:6px; background:#ffffff; text-align:center;">
         <strong>النتيجة النهائية:</strong> <span style="color:#16a34a; font-weight:bold; font-size:15px;">${d1ResultText}</span>
       </div>`
    : `<div style="display:grid; grid-template-columns: 1fr 1fr; gap:12px; margin-top:14px; border:1px solid #1e3a8a; padding:10px; border-radius:6px; background:#ffffff;">
         <div><strong>نتيجة الدور الأول:</strong> <span style="color:#d97706; font-weight:bold;">${d1ResultText}</span></div>
         <div><strong>نتيجة الدور الثاني:</strong> <span style="color:#15803d; font-weight:bold;">${d2ResultText}</span></div>
       </div>`;

  const container = document.getElementById('official-report-card-container');
  document.getElementById('results-list-wrapper').style.display = 'none';
  container.style.display = 'block';

  container.innerHTML = `
    <div class="no-print" style="margin-bottom: 10px; display: flex; gap: 8px;">
      <button type="button" class="btn btn-dark" onclick="closeOfficialReportCard()">🔙 العودة لقائمة النتائج (Esc)</button>
      <button type="button" class="btn btn-primary" onclick="window.print()">🖨️ طباعة بطاقة الدرجات الرسمية</button>
    </div>

    <div class="iraqi-card">
      <div style="text-align:center; background:#1e3a8a; color:white; padding:8px; border-radius:6px; margin-bottom:12px;">
        <h2 style="margin:0;">بطاقة الدرجات النهائية للعام الدراسي (${currentYear - 1} - ${currentYear})</h2>
      </div>

      <div class="iraqi-card-header">
        <div>
          <p style="margin:4px 0;"><strong>اسم الطالب:</strong> ${st.full_name}</p>
          <p style="margin:4px 0;"><strong>صفه وشعبته:</strong> ${st.stage} — شعبة (${st.section})</p>
          <p style="margin:4px 0;"><strong>رقمه في سجل القيد العام:</strong> ${st.reg_number || 'غير مسجل'}</p>
        </div>
        <div style="text-align:center;">
          <div style="font-size:28px;">🇮🇶</div>
          <strong style="color:#1e3a8a;">وزارة التربية العراقية</strong>
        </div>
        <div style="text-align:left;">
          <p style="margin:4px 0;"><strong>إدارة المدرسة:</strong></p>
          <p style="margin:4px 0; color:#1e3a8a; font-weight:bold;">${schoolName}</p>
        </div>
      </div>

      <table class="iraqi-table" style="width:100%;">
        <thead>
          <tr>
            <th>الدروس</th>
            <th>معدل الفصل الأول</th>
            <th>درجة نصف السنة</th>
            <th>معدل الفصل الثاني</th>
            <th>درجة السعي السنوي</th>
            <th>درجة الامتحان النهائي</th>
            <th>الدرجة النهائية</th>
            <th>درجة الإكمال</th>
            <th>الدرجة النهائية بعد الإكمال</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
          <tr style="background:#fef08a; font-weight:bold;">
            <td>المجموع الكلي</td>
            <td colspan="8" style="font-size:16px; color:#1e3a8a;">${grandTotal}</td>
          </tr>
        </tbody>
      </table>

      ${resultSummaryHtml}

      <div style="display:flex; justify-content:space-between; margin-top:24px; padding-top:10px; font-weight:bold;">
        <span>توقيع ولي الأمر (ف1): ...................</span>
        <span>توقيع ولي الأمر (نصف السنة): ...................</span>
        <span>مدير المدرسة: ${principalName}</span>
      </div>
    </div>
  `;
}

function closeOfficialReportCard() {
  document.getElementById('official-report-card-container').style.display = 'none';
  document.getElementById('results-list-wrapper').style.display = 'block';
}

// ========================================================
// 12. نافذة المدير (سجل حضور الملاك والتفويضات والمصادقة) + حقل الإشراف التربوي
// ========================================================
function updateStaffAttendance(teacherId, dateStr, statusVal, noteVal) {
  if (!staffAttendanceLog[dateStr]) staffAttendanceLog[dateStr] = {};
  const existing = staffAttendanceLog[dateStr][teacherId] || { status: 'حاضر', note: '' };
  staffAttendanceLog[dateStr][teacherId] = {
    status: statusVal !== null ? statusVal : existing.status,
    note: noteVal !== null ? noteVal : existing.note
  };
  localStorage.setItem('staff_attendance_log', JSON.stringify(staffAttendanceLog));
}

function grantTeacherModificationPermit() {
  const subName = document.getElementById('principal-auth-subject').value;
  if (!subName) return;

  const now = Date.now();
  const gov = gradeGovernance[subName] || {
    firstEntryAt: now - (31 * 24 * 60 * 60 * 1000),
    teacherPermitUntil: null,
    certifiedByPrincipal: false,
    supervisorPermitUntil: null
  };

  // إذا كانت النتائج قد رُحلت للمشرف التربوي، لا يملك المدير حق التفويض إلا بعد موافقة المشرف
  if (gov.certifiedByPrincipal) {
    if (!gov.supervisorPermitUntil || now >= gov.supervisorPermitUntil) {
      return alert(`⛔ لا يمكنك منح تصريح تعديل لمادة (${subName}) لأنها مُصادق عليها ومُرحلة للمشرف التربوي.\nيجب أولاً أن يمنح المشرف التربوي تفويضاً للمدير (لمدة 3 أيام)، وعندها يمكنك منح المدرس تصريحاً ليوم واحد.`);
    }
    // منح المدرس يوم واحد (24 ساعة) بعد تفويض المشرف
    gov.teacherPermitUntil = now + (24 * 60 * 60 * 1000);
    gradeGovernance[subName] = gov;
    saveGovernanceState();
    alert(`✅ تم منح مدرس مادة (${subName}) تصريح تعديل لمدة (يوم واحد - 24 ساعة) بناءً على تفويض المشرف التربوي.`);
    return;
  }

  // قبل الترحيل للمشرف: المدير يمنح المدرس 3 أيام
  gov.teacherPermitUntil = now + (3 * 24 * 60 * 60 * 1000);
  gradeGovernance[subName] = gov;
  saveGovernanceState();
  alert(`✅ تم منح مدرس مادة (${subName}) تصريح تعديل لمدة (3 أيام) بنجاح.`);
}

function principalCertifyAndSendToSupervisor() {
  const subName = document.getElementById('principal-auth-subject').value;
  if (!subName) return;
  if (!confirm(`هل أنت متأكد من مصادقة المدير وترحيل درجات مادة (${subName}) إلى المشرف التربوي؟\nملاحظة: بعد المصادقة تنتهي صلاحية المدير في التعديل إلا بتفويض من المشرف.`)) return;

  const now = Date.now();
  const gov = gradeGovernance[subName] || { firstEntryAt: now };
  gov.certifiedByPrincipal = true;
  gov.teacherPermitUntil = null;
  gov.supervisorPermitUntil = null;
  gradeGovernance[subName] = gov;
  saveGovernanceState();
  alert(`✅ تمت مصادقة المدير وترحيل نتائج مادة (${subName}) إلى المشرف التربوي بنجاح.`);
}

function renderPrincipalDashboard() {
  const dateEl = document.getElementById('staff-attendance-date');
  const selectedDate = dateEl && dateEl.value ? dateEl.value : new Date().toISOString().split('T')[0];

  const statsBar = document.getElementById('principal-stats-bar');
  if (statsBar) {
    statsBar.innerHTML = `
      <span class="stat-badge" style="background:#1e293b;">سجل الحضور اليومي للمدرسين والموظفين (${allTeachers.length} منتسب)</span>
      <span class="stat-badge">تاريخ الدوام: ${selectedDate}</span>
    `;
  }

  const tbody = document.getElementById('staff-attendance-tbody');
  if (tbody) {
    tbody.innerHTML = '';
    allTeachers.forEach(t => {
      const entry = (staffAttendanceLog[selectedDate] && staffAttendanceLog[selectedDate][t.id])
        ? staffAttendanceLog[selectedDate][t.id]
        : { status: 'حاضر', note: '' };

      tbody.innerHTML += `
        <tr>
          <td><strong>${t.name}</strong></td>
          <td>${t.specialty || '-'} (${t.subject || '-'})</td>
          <td dir="ltr" style="text-align:right;">${selectedDate}</td>
          <td>
            <select style="padding:4px 8px; font-weight:bold;" onchange="updateStaffAttendance(${t.id}, '${selectedDate}', this.value, null)">
              <option value="حاضر" ${entry.status === 'حاضر' ? 'selected' : ''}>✅ حاضر</option>
              <option value="غائب" ${entry.status === 'غائب' ? 'selected' : ''}>❌ غائب</option>
              <option value="مجاز" ${entry.status === 'مجاز' ? 'selected' : ''}>📝 إجازة اعتيادية / مرضية</option>
              <option value="إجازة زمنية" ${entry.status === 'إجازة زمنية' ? 'selected' : ''}>⏱️ إجازة زمنية</option>
            </select>
          </td>
          <td>
            <input type="text" value="${entry.note || ''}" placeholder="ملاحظة إدارية..." style="width:100%;" onchange="updateStaffAttendance(${t.id}, '${selectedDate}', null, this.value)">
          </td>
        </tr>
      `;
    });
  }

  // جدول حالة قفل الدرجات والتفويضات
  const govTbody = document.getElementById('governance-status-tbody');
  if (govTbody) {
    govTbody.innerHTML = '';
    const uniqueSubNames = Array.from(new Set(allSubjects.map(s => s.subject_name)));
    const list = uniqueSubNames.length > 0 ? uniqueSubNames : ['التربية الإسلامية', 'اللغة العربية', 'الرياضيات', 'الفيزياء'];

    list.forEach(subName => {
      const st = getSubjectGovernanceState(subName);
      const permitEnd = st.gov.teacherPermitUntil ? new Date(st.gov.teacherPermitUntil).toLocaleString('ar-IQ') : '-';
      govTbody.innerHTML += `
        <tr>
          <td><strong>${subName}</strong></td>
          <td>${st.statusLabel}</td>
          <td>${st.gov.certifiedByPrincipal ? '✅ مرحّلة للمشرف' : '⏳ لدى المدرسة'}</td>
          <td dir="ltr" style="text-align:right;">${permitEnd}</td>
        </tr>
      `;
    });
  }
}

// حقل الإشراف التربوي
function toggleSupervisorSubjectInput() {
  const type = document.getElementById('sup-type').value;
  document.getElementById('sup-subject-box').style.display = type === 'اختصاص مادة' ? 'block' : 'none';
}

function saveSupervisorVisit() {
  const name = document.getElementById('sup-name').value.trim();
  const type = document.getElementById('sup-type').value;
  const subject = type === 'اختصاص مادة' ? document.getElementById('sup-subject').value.trim() : 'كافة المواد';
  const date = document.getElementById('sup-visit-date').value;
  const notes = document.getElementById('sup-notes').value.trim();

  if (!name || !date) return alert('يرجى إدخال اسم المشرف وتاريخ الزيارة');

  supervisorVisits.unshift({
    id: Date.now(),
    name,
    type,
    subject,
    date,
    notes
  });
  localStorage.setItem('supervisor_visits', JSON.stringify(supervisorVisits));
  document.getElementById('sup-notes').value = '';
  populateLoginDropdowns();
  renderSupervisorDashboard();
}

function deleteSupervisorVisit(id) {
  if (!confirm('هل تريد حذف سجل هذه الزيارة الإشرافية؟')) return;
  supervisorVisits = supervisorVisits.filter(v => v.id != id);
  localStorage.setItem('supervisor_visits', JSON.stringify(supervisorVisits));
  renderSupervisorDashboard();
}

function supervisorGrantPrincipalPermit() {
  const subName = document.getElementById('sup-auth-subject').value;
  if (!subName) return;

  const now = Date.now();
  const gov = gradeGovernance[subName] || { firstEntryAt: now, certifiedByPrincipal: true };
  gov.certifiedByPrincipal = true;
  gov.supervisorPermitUntil = now + (3 * 24 * 60 * 60 * 1000); // 3 أيام للمدير
  gradeGovernance[subName] = gov;
  saveGovernanceState();
  renderSupervisorDashboard();
  alert(`🔑 تم منح مدير المدرسة تفويضاً إشرافياً لمدة (3 أيام) لتعديل مادة (${subName}).\nيمكن للمدير الآن منح مدرس المادة تصريحاً ليوم واحد لإجراء التعديل.`);
}

function renderSupervisorDashboard() {
  const visitsTbody = document.getElementById('supervisor-visits-tbody');
  const statsBar = document.getElementById('supervisor-stats-bar');
  if (statsBar) {
    const scopeText = currentSession.subjectFilter ? `مشرف مادة: ${currentSession.subjectFilter}` : 'المشرف الإداري العام';
    statsBar.innerHTML = `
      <span class="stat-badge" style="background:#1e293b;">سجل الزيارات الإشرافية (${supervisorVisits.length} زيارة)</span>
      <span class="stat-badge">${scopeText}</span>
    `;
  }

  if (visitsTbody) {
    visitsTbody.innerHTML = '';
    const filteredVisits = supervisorVisits.filter(v => {
      if (currentSession.role === 'supervisor' && currentSession.subjectFilter) {
        return v.subject === currentSession.subjectFilter || v.type === 'إداري عام';
      }
      return true;
    });

    filteredVisits.forEach(v => {
      const visitCountForSup = supervisorVisits.filter(x => x.name === v.name).length;
      visitsTbody.innerHTML += `
        <tr>
          <td><strong>${v.name}</strong></td>
          <td>${v.type} (${v.subject})</td>
          <td dir="ltr" style="text-align:right;">${v.date}</td>
          <td><span class="stat-badge">${visitCountForSup} زيارة</span></td>
          <td>${v.notes || '-'}</td>
          <td class="no-print">
            <button type="button" class="btn btn-danger" onclick="deleteSupervisorVisit(${v.id})">حذف</button>
          </td>
        </tr>
      `;
    });
  }

  // جدول اطلاع المشرف على المدرسين واختصاصاتهم
  const supTeachersTbody = document.getElementById('supervisor-teachers-tbody');
  if (supTeachersTbody) {
    supTeachersTbody.innerHTML = '';
    const visibleTeachers = allTeachers.filter(t => {
      if (currentSession.role === 'supervisor' && currentSession.subjectFilter) {
        return (t.subject || '').includes(currentSession.subjectFilter);
      }
      return true;
    });

    visibleTeachers.forEach(t => {
      supTeachersTbody.innerHTML += `
        <tr>
          <td><strong>${t.name}</strong></td>
          <td>${t.degree || '-'}</td>
          <td>${t.specialty || '-'}</td>
          <td><strong>${t.subject || '-'}</strong></td>
          <td>${t.lessons_count} حصة</td>
          <td>${t.stage_section}</td>
        </tr>
      `;
    });
  }
}

// ========================================================
// 13. التصدير الذكي والطباعة لنتائج البحث الظاهرة في التبويب الحالي
// ========================================================
function getActiveTableElement() {
  if (currentActiveTab === 'students-tab') return document.getElementById('students-table');
  if (currentActiveTab === 'sections-tab') {
    const secView = document.getElementById('section-students-view');
    if (secView && secView.style.display !== 'none') return document.getElementById('audit-table');
    return document.getElementById('left-sections-tab');
  }
  if (currentActiveTab === 'subjects-tab') {
    const visibleSub = Array.from(document.querySelectorAll('.subject-subview')).find(el => el.style.display !== 'none');
    return visibleSub ? (visibleSub.querySelector('table') || visibleSub) : document.getElementById('subjects-summary-table');
  }
  if (currentActiveTab === 'teacher-field-tab') {
    const visibleTf = Array.from(document.querySelectorAll('.tf-subview')).find(el => el.style.display !== 'none');
    return visibleTf ? (visibleTf.querySelector('table') || visibleTf) : document.getElementById('tf-gradebook-container');
  }
  if (currentActiveTab === 'results-tab') {
    const cardContainer = document.getElementById('official-report-card-container');
    if (cardContainer && cardContainer.style.display !== 'none') return cardContainer;
    return document.getElementById('final-results-table');
  }
  if (currentActiveTab === 'principal-tab') return document.getElementById('staff-attendance-table');
  if (currentActiveTab === 'supervisor-tab') return document.getElementById('supervisor-visits-table');
  return document.getElementById('teachers-cards-container');
}

function exportCurrentTable(format) {
  const element = getActiveTableElement();
  if (!element) return;

  const fileNamesMap = {
    'students-tab': 'قائمة_الطلاب',
    'teachers-tab': 'كشف_الملاك_والمدرسين',
    'sections-tab': 'جرد_الشعب_والمراحل',
    'subjects-tab': 'المواد_والجداول_المدرسية',
    'teacher-field-tab': 'سجل_المدرس',
    'results-tab': 'النتائج_النهائية',
    'principal-tab': 'سجل_المدير_وحضور_الملاك',
    'supervisor-tab': 'سجل_الإشراف_التربوي'
  };
  const baseName = `${fileNamesMap[currentActiveTab] || 'كشف_المدرسة'}_${new Date().toISOString().split('T')[0]}`;

  if (format === 'excel') {
    if (!window.XLSX) return alert('مكتبة Excel قيد التحميل، حاول بعد ثانية');
    const wb = XLSX.utils.table_to_book(element, { sheet: "النتائج" });
    XLSX.writeFile(wb, `${baseName}.xlsx`);
  } 
  else if (format === 'word') {
    const htmlContent = `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' dir='rtl'><head><meta charset='utf-8'></head><body>${element.outerHTML}</body></html>`;
    const blob = new Blob(['\ufeff', htmlContent], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${baseName}.doc`;
    link.click();
  } 
  else if (format === 'pdf') {
    if (!window.html2pdf) return alert('مكتبة PDF قيد التحميل، حاول بعد ثانية');
    const opt = {
      margin: 8,
      filename: `${baseName}.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2 },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape' }
    };
    html2pdf().set(opt).from(element).save();
  }
}

function printTable(includeGrades) {
  if (includeGrades) {
    document.body.classList.remove('hide-grades-print');
  } else {
    document.body.classList.add('hide-grades-print');
  }
  window.print();
}

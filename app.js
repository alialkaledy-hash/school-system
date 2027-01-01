// ========================================================
// 1. إعدادات الاتصال وأسماء الجداول (عدلها لتطابق مشروعك القديم)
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
let currentActiveTab = 'students-tab';
let undoStack = [];
let redoStack = [];

const AVATAR_BOY = "data:image/svg+xml;utf8,<svg xmlns='http://w3.org' viewBox='0 0 100 100'><rect width='100' height='100' fill='%23dbeafe'/><circle cx='50' cy='38' r='18' fill='%232563eb'/><path d='M20 88 C20 65, 80 65, 80 88' fill='%232563eb'/></svg>";
const AVATAR_GIRL = "data:image/svg+xml;utf8,<svg xmlns='http://w3.org' viewBox='0 0 100 100'><rect width='100' height='100' fill='%23fce7f3'/><circle cx='50' cy='38' r='18' fill='%23db2777'/><path d='M20 88 C20 65, 80 65, 80 88' fill='%23db2777'/></svg>";

// ========================================================
// 2. دوال الواجهة والتنقل
// ========================================================
function showStatusBanner(msg, isError = false) {
  const bar = document.getElementById('db-status-bar');
  if (!bar) return;
  bar.style.display = 'block';
  bar.style.background = isError ? '#fee2e2' : '#fef3c7';
  bar.style.color = isError ? '#991b1b' : '#92400e';
  bar.innerText = msg;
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

  if (tabId === 'teacher-field-tab') {
    renderTeacherField();
  }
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

function calculateStudentGradeEvaluation(gradesObj) {
  if (!gradesObj || Object.keys(gradesObj).length === 0) return 'لا توجد درجات';
  const values = Object.values(gradesObj).map(Number).filter(n => !isNaN(n));
  if (values.length === 0) return 'لا توجد درجات';

  const hasFail = values.some(v => v < 50);
  const avg = values.reduce((a, b) => a + b, 0) / values.length;
  const avgText = `(${avg.toFixed(1)}%)`;

  if (hasFail) return `<span style="color:#dc2626; font-weight:bold;">مكمل / راسب ${avgText}</span>`;
  if (avg >= 90) return `<span style="color:#16a34a; font-weight:bold;">امتياز ${avgText}</span>`;
  if (avg >= 80) return `<span style="color:#0284c7; font-weight:bold;">جيد جداً ${avgText}</span>`;
  if (avg >= 70) return `<span style="color:#2563eb; font-weight:bold;">جيد ${avgText}</span>`;
  if (avg >= 60) return `<span style="color:#d97706; font-weight:bold;">متوسط ${avgText}</span>`;
  return `<span style="color:#475569; font-weight:bold;">مقبول ${avgText}</span>`;
}

// ========================================================
// 3. التهيئة وتحميل البيانات عند فتح الصفحة
// ========================================================
document.addEventListener('DOMContentLoaded', async () => {
  const savedSchool = localStorage.getItem('school_name');
  if (savedSchool) {
    document.getElementById('school-name-display').innerText = '🏫 ' + savedSchool;
  }

  updateDefaultAvatar('student');
  updateDefaultAvatar('teacher');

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
      stage: s.stage || s.grade_level || 'الأول',
      section: s.section || s.class_section || 'أ',
      gender: s.gender || 'ذكر',
      status: s.status || 'مستمر بالدراسة',
      behavior: s.behavior || 'لم يُقيّم بعد',
      notes: s.notes || ''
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
  populateDropdowns();
  renderStudentsTable();
  renderAuditTable();
  renderTeachersList();
  renderGradesTable();
  renderTeacherField();
}

// ========================================================
// 4. نظام التراجع والإعادة (Undo / Redo)
// ========================================================
function pushUndoState(actionObj) {
  undoStack.push(actionObj);
  redoStack = [];
  updateUndoRedoButtons();
}

function updateUndoRedoButtons() {
  document.getElementById('btn-undo').disabled = undoStack.length === 0;
  document.getElementById('btn-redo').disabled = redoStack.length === 0;
}

async function undoAction() {
  if (undoStack.length === 0) return;
  const lastAction = undoStack.pop();
  redoStack.push(lastAction);

  if (supabaseClient) {
    if (lastAction.type === 'delete') {
      const { id, ...recordWithoutId } = lastAction.data;
      await supabaseClient.from(lastAction.table).insert([recordWithoutId]);
    } else if (lastAction.type === 'update') {
      await supabaseClient.from(lastAction.table).update(lastAction.oldData).eq('id', lastAction.id);
    }
    await refreshAllData();
  }
  updateUndoRedoButtons();
}

async function redoAction() {
  if (redoStack.length === 0) return;
  const action = redoStack.pop();
  undoStack.push(action);

  if (supabaseClient) {
    if (action.type === 'delete') {
      await supabaseClient.from(action.table).delete().eq('id', action.data.id);
    } else if (action.type === 'update') {
      await supabaseClient.from(action.table).update(action.newData).eq('id', action.id);
    }
    await refreshAllData();
  }
  updateUndoRedoButtons();
}

// ========================================================
// 5. إدارة الطلاب + الحالة + السلوك + الملاحظات
// ========================================================
async function saveStudent() {
  const id = document.getElementById('student-id').value;
  const preview = document.getElementById('student-photo-preview');
  const payload = {
    full_name: document.getElementById('student-name').value.trim(),
    gender: document.getElementById('student-gender').value,
    attendance: document.getElementById('student-attendance').value,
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
      const oldStudent = allStudents.find(s => s.id == id);
      const { error } = await supabaseClient.from(STUDENTS_TABLE).update(payload).eq('id', id);
      if (error) return alert('خطأ في التعديل: ' + error.message);
      pushUndoState({ type: 'update', table: STUDENTS_TABLE, id: id, oldData: oldStudent, newData: payload });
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
      allStudents.unshift({ id: Date.now(), ...payload, grades: {} });
    }
    saveToLocalFallback();
    renderAllViews();
  }

  resetStudentForm();
}

function editStudentById(id) {
  const st = allStudents.find(s => s.id == id);
  if (!st) return;

  switchTab('students-tab', document.querySelectorAll('.nav-btn')[0]);

  document.getElementById('student-id').value = st.id;
  document.getElementById('student-name').value = st.full_name;
  document.getElementById('student-gender').value = st.gender || 'ذكر';
  document.getElementById('student-attendance').value = st.attendance || 'حاضر';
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
    pushUndoState({ type: 'delete', table: STUDENTS_TABLE, data: st });
    await refreshAllData();
  } else {
    allStudents = allStudents.filter(s => s.id != id);
    saveToLocalFallback();
    renderAllViews();
  }
}

function deleteSelectedStudentBySearch() {
  const q = document.getElementById('search-student-input').value.trim();
  if (!q) return alert('اكتب اسم الطالب في مربع البحث أولاً لتحديد قيده');
  const match = allStudents.find(s => s.full_name.includes(q));
  if (!match) return alert('لم يتم العثور على طالب بهذا الاسم');
  deleteStudent(match.id);
}

function renderStudentsTable() {
  const q = document.getElementById('search-student-input').value.trim();
  const tbody = document.getElementById('students-tbody');
  tbody.innerHTML = '';

  const filtered = allStudents.filter(s => s.full_name.includes(q));
  filtered.forEach(st => {
    const hasCustom = st.photo_url && !st.photo_url.startsWith('data:image/svg+xml');
    const avatar = hasCustom ? st.photo_url : (st.gender === 'أنثى' ? AVATAR_GIRL : AVATAR_BOY);
    const gradesSummary = st.grades && Object.keys(st.grades).length > 0
      ? Object.entries(st.grades).map(([k, v]) => `${k}: ${v}`).join(' | ')
      : 'لا توجد درجات';
    const statusBadge = (st.status === 'منقطع' || st.status === 'مفصول')
      ? `<span style="color:#dc2626; font-weight:bold;">${st.status}</span>`
      : `<span style="color:#16a34a; font-weight:bold;">${st.status || 'مستمر بالدراسة'}</span>`;

    tbody.innerHTML += `
      <tr>
        <td><img src="${avatar}" style="width:40px; height:40px; border-radius:50%; object-fit:cover;"></td>
        <td><span class="clickable-name" onclick="editStudentById(${st.id})">${st.full_name}</span></td>
        <td>${st.stage} (${st.section})</td>
        <td>${statusBadge}</td>
        <td><strong>${st.behavior || 'لم يُقيّم بعد'}</strong></td>
        <td>${st.attendance || 'حاضر'}</td>
        <td class="grade-col">${gradesSummary}</td>
        <td>${st.notes || '-'}</td>
        <td class="no-print">
          <button type="button" class="btn btn-blue" onclick="editStudentById(${st.id})">تعديل</button>
          <button type="button" class="btn btn-danger" onclick="deleteStudent(${st.id})">حذف</button>
        </td>
      </tr>
    `;
  });
}

function filterStudentsTable() { renderStudentsTable(); }

// ========================================================
// 6. إدارة الشعب والمراحل (الدرجات لكل المواد + التقديرات + الملاحظات)
// ========================================================
function renderAuditTable() {
  const nameFilter = document.getElementById('audit-student-name').value.trim();
  const stageFilter = document.getElementById('audit-stage-filter').value;
  const sectionFilter = document.getElementById('audit-section-filter').value;

  const statsBar = document.getElementById('sections-stats-bar');
  const stageCounts = {};
  allStudents.forEach(s => {
    const key = `${s.stage} - شعبة ${s.section}`;
    stageCounts[key] = (stageCounts[key] || 0) + 1;
  });

  statsBar.innerHTML = `<span class="stat-badge" style="background:#1e293b;">إجمالي المدرسة: ${allStudents.length} طالب</span>`;
  Object.entries(stageCounts).forEach(([label, count]) => {
    statsBar.innerHTML += `<span class="stat-badge">${label}: ${count} طالب</span>`;
  });

  const tbody = document.getElementById('audit-tbody');
  tbody.innerHTML = '';

  const filtered = allStudents.filter(s => {
    const matchName = !nameFilter || s.full_name.includes(nameFilter);
    const matchStage = stageFilter === 'all' || s.stage === stageFilter;
    const matchSec = sectionFilter === 'all' || s.section === sectionFilter;
    return matchName && matchStage && matchSec;
  });

  filtered.forEach(st => {
    const gradesText = st.grades && Object.keys(st.grades).length > 0
      ? Object.entries(st.grades).map(([k, v]) => `<strong>${k}:</strong> ${v}`).join(' | ')
      : 'لا توجد درجات';
    const evaluationHtml = calculateStudentGradeEvaluation(st.grades);

    tbody.innerHTML += `
      <tr>
        <td><span class="clickable-name" onclick="editStudentById(${st.id})" title="اضغط لعرض التفاصيل أو التعديل">${st.full_name}</span></td>
        <td>${st.stage} - شعبة ${st.section}</td>
        <td class="grade-col">${gradesText}</td>
        <td class="grade-col">${evaluationHtml}</td>
        <td>${st.status || 'مستمر بالدراسة'} <br><small style="color:#475569;">السلوك: ${st.behavior || 'لم يُقيّم'}</small></td>
        <td>${st.notes || '-'}</td>
        <td class="no-print">
          <button type="button" class="btn btn-blue" onclick="editStudentById(${st.id})">تفاصيل / تعديل</button>
        </td>
      </tr>
    `;
  });
}

// ========================================================
// 7. إدارة الملاك والمدرسين + تحديد جميع المراحل وجميع الشعب
// ========================================================
function toggleAllStages(masterCb) {
  document.querySelectorAll('.stage-cb').forEach(cb => {
    cb.checked = masterCb.checked;
  });
  toggleSections();
}

function toggleAllSections(masterCb) {
  document.querySelectorAll('.section-cb').forEach(cb => {
    cb.checked = masterCb.checked;
  });
}

function syncAllSectionsCheckbox() {
  const allSecCbs = Array.from(document.querySelectorAll('.section-cb'));
  const allSecMaster = document.getElementById('select-all-sections');
  if (allSecMaster) {
    allSecMaster.checked = allSecCbs.length > 0 && allSecCbs.every(c => c.checked);
  }
}

function toggleSections() {
  const allStageCbs = Array.from(document.querySelectorAll('.stage-cb'));
  const checked = allStageCbs.filter(c => c.checked);
  const allStagesMaster = document.getElementById('select-all-stages');
  if (allStagesMaster) {
    allStagesMaster.checked = allStageCbs.length > 0 && checked.length === allStageCbs.length;
  }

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

  if (!payload.name) return alert('يرجى إدخال اسم الأستاذ');

  if (supabaseClient) {
    if (id) {
      const oldT = allTeachers.find(t => t.id == id);
      const { error } = await supabaseClient.from(TEACHERS_TABLE).update(payload).eq('id', id);
      if (error) return alert('خطأ في التعديل: ' + error.message);
      pushUndoState({ type: 'update', table: TEACHERS_TABLE, id: id, oldData: oldT, newData: payload });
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
  if (!confirm(`⚠️ تحذير هام: هل أنت متأكد من حذف قيد الأستاذ (${t.name})؟`)) return;

  if (supabaseClient) {
    await supabaseClient.from(TEACHERS_TABLE).delete().eq('id', id);
    pushUndoState({ type: 'delete', table: TEACHERS_TABLE, data: t });
    await refreshAllData();
  } else {
    allTeachers = allTeachers.filter(x => x.id != id);
    saveToLocalFallback();
    renderAllViews();
  }
}

function deleteSelectedTeacherBySearch() {
  const q = document.getElementById('search-teacher-input').value.trim();
  if (!q) return alert('اكتب اسم الأستاذ في مربع البحث أولاً');
  const match = allTeachers.find(t => t.name.includes(q));
  if (!match) return alert('لم يتم العثور على أستاذ بهذا الاسم');
  deleteTeacher(match.id);
}

function renderTeachersList() {
  const q = document.getElementById('search-teacher-input').value.trim();
  const container = document.getElementById('teachers-cards-container');
  container.innerHTML = '';

  allTeachers.filter(t => t.name.includes(q) || (t.subject || '').includes(q)).forEach(t => {
    const hasCustom = t.photo_url && !t.photo_url.startsWith('data:image/svg+xml');
    const avatar = hasCustom ? t.photo_url : (t.gender === 'أنثى' ? AVATAR_GIRL : AVATAR_BOY);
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
        <div style="display:flex; gap:6px; margin-top:auto;">
          <button type="button" class="btn btn-blue" style="flex:1; justify-content:center;" onclick="editTeacher(${t.id})">تعديل</button>
          <button type="button" class="btn btn-danger" style="flex:1; justify-content:center;" onclick="deleteTeacher(${t.id})">حذف</button>
        </div>
      </div>
    `;
  });
}

function filterTeachersList() { renderTeachersList(); }

// ========================================================
// 8. المواد الدراسية والدرجات
// ========================================================
function populateDropdowns() {
  const teacherSelect = document.getElementById('new-subject-teacher');
  teacherSelect.innerHTML = '';
  allTeachers.forEach(t => {
    teacherSelect.innerHTML += `<option value="${t.username}">${t.name} (${t.subject || ''})</option>`;
  });

  const tfRoleSelect = document.getElementById('tf-viewer-role');
  const currentTfRole = tfRoleSelect ? tfRoleSelect.value : 'admin';
  if (tfRoleSelect) {
    tfRoleSelect.innerHTML = `<option value="admin">مدير المدرسة (عرض جميع درجات الطلاب)</option>`;
    allTeachers.forEach(t => {
      tfRoleSelect.innerHTML += `<option value="${t.username}">الأستاذ: ${t.name} (مادة: ${t.subject || 'غير محددة'})</option>`;
    });
    tfRoleSelect.value = currentTfRole;
  }

  const subSelect = document.getElementById('filter-grade-subject');
  subSelect.innerHTML = '';
  if (allSubjects.length === 0) {
    subSelect.innerHTML = `<option value="">لا توجد مواد مضافة بعد</option>`;
  } else {
    allSubjects.forEach(sub => {
      subSelect.innerHTML += `<option value="${sub.subject_name}">${sub.subject_name} (${sub.stage_name})</option>`;
    });
  }
}

async function addSubject() {
  const name = document.getElementById('new-subject-name').value.trim();
  const stage = document.getElementById('new-subject-stage').value;
  const teacherUser = document.getElementById('new-subject-teacher').value;

  if (!name) return alert('أدخل اسم المادة الدراسية');
  if (supabaseClient) {
    await supabaseClient.from(SUBJECTS_TABLE).insert([{ subject_name: name, stage_name: stage, teacher_username: teacherUser }]);
    await refreshAllData();
  } else {
    allSubjects.push({ id: Date.now(), subject_name: name, stage_name: stage, teacher_username: teacherUser });
    saveToLocalFallback();
    renderAllViews();
  }
  document.getElementById('new-subject-name').value = '';
}

function renderGradesTable() {
  const selectedSubject = document.getElementById('filter-grade-subject').value;
  const stageFilter = document.getElementById('filter-grade-stage').value;
  const sectionFilter = document.getElementById('filter-grade-section').value;
  const tbody = document.getElementById('grades-tbody');
  tbody.innerHTML = '';

  if (!selectedSubject) return;

  const filteredStudents = allStudents.filter(st => {
    const matchStage = stageFilter === 'all' || st.stage === stageFilter;
    const matchSec = sectionFilter === 'all' || st.section === sectionFilter;
    return matchStage && matchSec;
  });

  filteredStudents.forEach(st => {
    const currentGrade = (st.grades && st.grades[selectedSubject] !== undefined) ? st.grades[selectedSubject] : '';
    tbody.innerHTML += `
      <tr>
        <td><span class="clickable-name" onclick="editStudentById(${st.id})">${st.full_name}</span></td>
        <td>${st.stage}</td>
        <td>${st.section}</td>
        <td><strong>${selectedSubject}</strong></td>
        <td class="grade-col">
          <input type="number" min="0" max="100" value="${currentGrade}" 
                 style="width:80px; text-align:center; font-weight:bold;"
                 onchange="updateStudentGrade(${st.id}, '${selectedSubject}', this.value)">
        </td>
      </tr>
    `;
  });
}

async function updateStudentGrade(studentId, subjectName, newGrade) {
  const st = allStudents.find(s => s.id == studentId);
  if (!st) return;
  const updatedGrades = { ...(st.grades || {}), [subjectName]: Number(newGrade) };
  st.grades = updatedGrades;
  if (supabaseClient) {
    await supabaseClient.from(STUDENTS_TABLE).update({ grades: updatedGrades }).eq('id', studentId);
  } else {
    saveToLocalFallback();
  }
  renderStudentsTable();
  renderAuditTable();
  renderTeacherField();
}

// ========================================================
// 9. تبويب حقل المدرس (البحث بالنطاق + صلاحية عرض الدرجات + تقييم السلوك)
// ========================================================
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
  renderAuditTable();
}

function renderTeacherField() {
  const viewerRoleEl = document.getElementById('tf-viewer-role');
  const stageFilterEl = document.getElementById('tf-stage-filter');
  const sectionFilterEl = document.getElementById('tf-section-filter');
  const searchInputEl = document.getElementById('tf-student-search');

  if (!viewerRoleEl || !stageFilterEl || !sectionFilterEl) return;

  const viewerRole = viewerRoleEl.value;
  const stageFilter = stageFilterEl.value;
  const sectionFilter = sectionFilterEl.value;
  const searchQuery = searchInputEl ? searchInputEl.value.trim() : '';

  let teacherObj = null;
  let teacherSubject = '';
  if (viewerRole !== 'admin') {
    teacherObj = allTeachers.find(t => t.username === viewerRole);
    teacherSubject = teacherObj ? (teacherObj.subject || '') : '';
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
        <td style="padding: 6px 10px; font-size: 13px;">
          <span class="clickable-name" onclick="editStudentById(${st.id})">${st.full_name}</span>
        </td>
        <td style="padding: 6px 10px; font-size: 12px;">${st.stage} - ${st.section}</td>
      </tr>
    `;
  });

  const resultStudents = scopeStudents.filter(st => !searchQuery || st.full_name.includes(searchQuery));

  const headerInfo = document.getElementById('tf-header-info');
  const scopeLabel = `${stageFilter === 'all' ? 'جميع المراحل' : 'المرحلة: ' + stageFilter} | ${sectionFilter === 'all' ? 'جميع الشعب' : 'شعبة: ' + sectionFilter}`;
  const permLabel = viewerRole === 'admin' ? 'صلاحية مدير المدرسة (جميع الدرجات)' : `صلاحية مدرس المادة (${teacherSubject || 'غير محددة'})`;
  headerInfo.innerHTML = `
    <span class="stat-badge" style="background:#1e293b;">النطاق: ${scopeLabel} (${resultStudents.length} طالب)</span>
    <span class="stat-badge">${permLabel}</span>
  `;

  const colHeader = document.getElementById('tf-grades-col-header');
  colHeader.innerText = viewerRole === 'admin' ? 'جميع درجات الطالب' : `درجة مادة (${teacherSubject || 'المادة'})`;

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
      if (teacherSubject && st.grades && st.grades[teacherSubject] !== undefined) {
        gradesDisplay = `<strong style="color:#16a34a; font-size:15px;">${st.grades[teacherSubject]}</strong>`;
      } else {
        gradesDisplay = '<span style="color:#64748b;">لا توجد درجة لهذه المادة</span>';
      }
    }

    const currentBehavior = st.behavior || 'لم يُقيّم بعد';
    const behaviorOptions = behaviors.map(b => `<option value="${b}" ${currentBehavior === b ? 'selected' : ''}>${b}</option>`).join('');

    resultsTbody.innerHTML += `
      <tr>
        <td><img src="${avatar}" style="width:40px; height:40px; border-radius:50%; object-fit:cover;"></td>
        <td><span class="clickable-name" onclick="editStudentById(${st.id})" title="اضغط للانتقال إلى سجل الطالب وصورته">${st.full_name}</span></td>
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
}

// ========================================================
// 10. التصدير (PDF / Word / Excel) والطباعة بالخصوصية
// ========================================================
function getActiveTableElement() {
  if (currentActiveTab === 'students-tab') return document.getElementById('students-table');
  if (currentActiveTab === 'sections-tab') return document.getElementById('audit-table');
  if (currentActiveTab === 'subjects-tab') return document.getElementById('grades-table');
  if (currentActiveTab === 'teacher-field-tab') return document.getElementById('tf-results-table');
  return document.getElementById('teachers-cards-container');
}

function exportCurrentTable(format) {
  const element = getActiveTableElement();
  if (!element) return;

  if (format === 'excel') {
    if (!window.XLSX) return alert('مكتبة Excel قيد التحميل، حاول بعد ثانية');
    const wb = XLSX.utils.table_to_book(element, { sheet: "القائمة" });
    XLSX.writeFile(wb, `كشف_المدرسة_${Date.now()}.xlsx`);
  } 
  else if (format === 'word') {
    const htmlContent = `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' dir='rtl'><head><meta charset='utf-8'></head><body>${element.outerHTML}</body></html>`;
    const blob = new Blob(['\ufeff', htmlContent], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `كشف_المدرسة_${Date.now()}.doc`;
    link.click();
  } 
  else if (format === 'pdf') {
    if (!window.html2pdf) return alert('مكتبة PDF قيد التحميل، حاول بعد ثانية');
    const opt = {
      margin: 10,
      filename: `كشف_المدرسة_${Date.now()}.pdf`,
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

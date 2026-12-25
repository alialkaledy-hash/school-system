// ========================================================
// 1. إعداد الاتصال بـ Supabase (ضع مفاتيح مشروعك القديم هنا)
// ========================================================
const SUPABASE_URL = 'ضع_رابط_مشروعك_هنا';
const SUPABASE_KEY = 'ضع_مفتاح_ANON_KEY_هنا';
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let allStudents = [];
let allTeachers = [];
let allSubjects = [];
let currentActiveTab = 'students-tab';
let undoStack = [];
let redoStack = [];

const AVATAR_BOY = "data:image/svg+xml;utf8,<svg xmlns='http://w3.org' viewBox='0 0 100 100'><rect width='100' height='100' fill='%23dbeafe'/><circle cx='50' cy='38' r='18' fill='%232563eb'/><path d='M20 88 C20 65, 80 65, 80 88' fill='%232563eb'/></svg>";
const AVATAR_GIRL = "data:image/svg+xml;utf8,<svg xmlns='http://w3.org' viewBox='0 0 100 100'><rect width='100' height='100' fill='%23fce7f3'/><circle cx='50' cy='38' r='18' fill='%23db2777'/><path d='M20 88 C20 65, 80 65, 80 88' fill='%23db2777'/></svg>";

// ========================================================
// 2. التهيئة وتحميل اسم المدرسة والبيانات القديمة
// ========================================================
document.addEventListener('DOMContentLoaded', async () => {
  updateDefaultAvatar('student');
  updateDefaultAvatar('teacher');
  await loadSchoolSettings();
  await refreshAllData();
});

async function loadSchoolSettings() {
  try {
    const { data } = await supabaseClient.from('school_settings').select('*').eq('id', 1).single();
    if (data && data.school_name) {
      document.getElementById('school-name-display').innerText = '🏫 ' + data.school_name;
    }
  } catch (e) {
    const localName = localStorage.getItem('school_name');
    if (localName) document.getElementById('school-name-display').innerText = '🏫 ' + localName;
  }
}

async function editSchoolName() {
  const current = document.getElementById('school-name-display').innerText.replace('🏫 ', '').trim();
  const newName = prompt('أدخل اسم المدرسة الجديد:', current);
  if (!newName || !newName.trim()) return;

  const cleanName = newName.trim();
  document.getElementById('school-name-display').innerText = '🏫 ' + cleanName;
  localStorage.setItem('school_name', cleanName);

  await supabaseClient.from('school_settings').upsert({ id: 1, school_name: cleanName });
}

async function refreshAllData() {
  try {
    const [stRes, tcRes, sbRes] = await Promise.all([
      supabaseClient.from('students').select('*').order('id', { ascending: false }),
      supabaseClient.from('teachers').select('*').order('id', { ascending: false }),
      supabaseClient.from('subjects').select('*').order('id', { ascending: true })
    ]);

    if (stRes.error) console.error('خطأ الطلاب:', stRes.error.message);
    if (tcRes.error) console.error('خطأ المدرسين:', tcRes.error.message);

    // مواءمة البيانات القديمة مع الجديدة تلقائياً
    allStudents = (stRes.data || []).map(s => ({
      ...s,
      full_name: s.full_name || s.name || s.student_name || 'بدون اسم',
      stage: s.stage || 'الأول',
      section: s.section || 'أ',
      gender: s.gender || 'ذكر'
    }));

    allTeachers = (tcRes.data || []).map(t => ({
      ...t,
      name: t.name || t.teacher_name || 'بدون اسم',
      gender: t.gender || 'ذكر',
      stage_section: t.stage_section || 'غير محدد'
    }));

    allSubjects = sbRes.data || [];

    populateRoleAndSubjectDropdowns();
    renderStudentsTable();
    renderAuditTable();
    renderTeachersList();
    renderGradesTable();
  } catch (err) {
    console.error('خطأ في الاتصال بقاعدة البيانات:', err);
  }
}

function switchTab(tabId, btnElement) {
  currentActiveTab = tabId;
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  if (btnElement) btnElement.classList.add('active');

  document.querySelectorAll('.tab-section').forEach(sec => sec.classList.remove('active'));
  document.getElementById('right-' + tabId).classList.add('active');
  document.getElementById('left-' + tabId).classList.add('active');
}

// ========================================================
// 3. الصور التفاعلية والأيقونات حسب الجنس
// ========================================================
function updateDefaultAvatar(type) {
  const gender = document.getElementById(`${type}-gender`).value;
  const preview = document.getElementById(`${type}-photo-preview`);
  if (!preview.dataset.customImage) {
    preview.src = (gender === 'أنثى') ? AVATAR_GIRL : AVATAR_BOY;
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

  if (lastAction.type === 'delete') {
    const { id, ...recordWithoutId } = lastAction.data;
    await supabaseClient.from(lastAction.table).insert([recordWithoutId]);
  } else if (lastAction.type === 'update') {
    await supabaseClient.from(lastAction.table).update(lastAction.oldData).eq('id', lastAction.id);
  }
  updateUndoRedoButtons();
  await refreshAllData();
}

async function redoAction() {
  if (redoStack.length === 0) return;
  const action = redoStack.pop();
  undoStack.push(action);

  if (action.type === 'delete') {
    await supabaseClient.from(action.table).delete().eq('id', action.data.id);
  } else if (action.type === 'update') {
    await supabaseClient.from(action.table).update(action.newData).eq('id', action.id);
  }
  updateUndoRedoButtons();
  await refreshAllData();
}

// ========================================================
// 5. إدارة الطلاب + الانتقال التلقائي لقيد جديد بعد الحفظ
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
    phone_address: document.getElementById('student-phone').value.trim(),
    photo_url: preview.src
  };

  if (!payload.full_name) return alert('يرجى إدخال اسم الطالب');

  if (id) {
    const oldStudent = allStudents.find(s => s.id == id);
    const { error } = await supabaseClient.from('students').update(payload).eq('id', id);
    if (error) return alert('خطأ في التعديل: ' + error.message);
    pushUndoState({ type: 'update', table: 'students', id: id, oldData: oldStudent, newData: payload });
  } else {
    const { error } = await supabaseClient.from('students').insert([payload]);
    if (error) return alert('خطأ في الحفظ: ' + error.message);
  }

  // الانتقال التلقائي لقيد جديد فور الحفظ
  resetStudentForm();
  await refreshAllData();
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
  document.getElementById('student-phone').value = st.phone_address || '';

  const preview = document.getElementById('student-photo-preview');
  preview.src = st.photo_url || (st.gender === 'أنثى' ? AVATAR_GIRL : AVATAR_BOY);
  preview.dataset.customImage = st.photo_url ? "true" : "";
}

function resetStudentForm() {
  document.getElementById('student-id').value = '';
  document.getElementById('student-name').value = '';
  document.getElementById('student-phone').value = '';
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

  await supabaseClient.from('students').delete().eq('id', id);
  pushUndoState({ type: 'delete', table: 'students', data: st });
  await refreshAllData();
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
    const avatar = st.photo_url || (st.gender === 'أنثى' ? AVATAR_GIRL : AVATAR_BOY);
    const gradesSummary = st.grades ? Object.entries(st.grades).map(([k, v]) => `${k}: ${v}`).join(' | ') : 'لا توجد درجات';
    tbody.innerHTML += `
      <tr>
        <td><img src="${avatar}" style="width:40px; height:40px; border-radius:50%; object-fit:cover;"></td>
        <td><span class="clickable-name" onclick="editStudentById(${st.id})">${st.full_name}</span></td>
        <td>${st.gender || 'ذكر'}</td>
        <td>${st.stage}</td>
        <td>${st.section}</td>
        <td>${st.attendance || 'حاضر'}</td>
        <td class="grade-col">${gradesSummary}</td>
        <td class="no-print">
          <button class="btn btn-blue" onclick="editStudentById(${st.id})">تعديل</button>
          <button class="btn btn-danger" onclick="deleteStudent(${st.id})">حذف</button>
        </td>
      </tr>
    `;
  });
}

function filterStudentsTable() { renderStudentsTable(); }

// ========================================================
// 6. إدارة الشعب والمراحل والجرودات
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
    const gradesText = st.grades ? Object.entries(st.grades).map(([k, v]) => `${k}: ${v}`).join(' ، ') : '-';
    tbody.innerHTML += `
      <tr>
        <td><span class="clickable-name" onclick="editStudentById(${st.id})">${st.full_name}</span></td>
        <td>${st.stage}</td>
        <td>${st.section}</td>
        <td>${st.attendance || 'حاضر'}</td>
        <td class="grade-col">${gradesText}</td>
      </tr>
    `;
  });
}

// ========================================================
// 7. إدارة المدرسين + الانتقال التلقائي لقيد جديد بعد الحفظ
// ========================================================
function toggleSections() {
  const checked = document.querySelectorAll('.stage-cb:checked');
  const container = document.getElementById('sections-container');
  container.style.display = checked.length > 0 ? 'block' : 'none';
  if (checked.length === 0) document.querySelectorAll('.section-cb').forEach(c => c.checked = false);
}

function getSelectedStagesAndSections() {
  const stages = Array.from(document.querySelectorAll('.stage-cb:checked')).map(c => c.value);
  const sections = Array.from(document.querySelectorAll('.section-cb:checked')).map(c => c.value);
  if (stages.length === 0) return 'غير محدد';
  return `${stages.join('، ')}${sections.length ? ' / شعبة (' + sections.join('، ') + ')' : ''}`;
}

function setCheckboxesFromSavedText(text) {
  document.querySelectorAll('.stage-cb, .section-cb').forEach(c => c.checked = false);
  if (!text || text === 'غير محدد') return toggleSections();

  const [stagesPart, secPart] = text.split(' / شعبة ');
  const savedStages = (stagesPart || '').split('، ').map(s => s.trim());
  const savedSecs = (secPart || '').replace(/[()]/g, '').split('، ').map(s => s.trim());

  document.querySelectorAll('.stage-cb').forEach(c => { if (savedStages.includes(c.value)) c.checked = true; });
  toggleSections();
  document.querySelectorAll('.section-cb').forEach(c => { if (savedSecs.includes(c.value)) c.checked = true; });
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

  if (id) {
    const oldT = allTeachers.find(t => t.id == id);
    const { error } = await supabaseClient.from('teachers').update(payload).eq('id', id);
    if (error) return alert('خطأ في التعديل: ' + error.message);
    pushUndoState({ type: 'update', table: 'teachers', id: id, oldData: oldT, newData: payload });
  } else {
    const { error } = await supabaseClient.from('teachers').insert([payload]);
    if (error) return alert('خطأ في الحفظ: ' + error.message);
  }

  // الانتقال التلقائي لقيد جديد فور الحفظ
  resetTeacherForm();
  await refreshAllData();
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
  preview.src = t.photo_url || (t.gender === 'أنثى' ? AVATAR_GIRL : AVATAR_BOY);
  preview.dataset.customImage = t.photo_url ? "true" : "";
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

  await supabaseClient.from('teachers').delete().eq('id', id);
  pushUndoState({ type: 'delete', table: 'teachers', data: t });
  await refreshAllData();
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
    const avatar = t.photo_url || (t.gender === 'أنثى' ? AVATAR_GIRL : AVATAR_BOY);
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
          <button class="btn btn-blue" style="flex:1; justify-content:center;" onclick="editTeacher(${t.id})">تعديل</button>
          <button class="btn btn-danger" style="flex:1; justify-content:center;" onclick="deleteTeacher(${t.id})">حذف</button>
        </div>
      </div>
    `;
  });
}

function filterTeachersList() { renderTeachersList(); }

// ========================================================
// 8. المواد الدراسية وصلاحيات المدرسين والدرجات
// ========================================================
function populateRoleAndSubjectDropdowns() {
  const roleSelect = document.getElementById('current-user-role');
  const currentVal = roleSelect.value;
  roleSelect.innerHTML = `<option value="admin">مدير النظام (Admin - صلاحية كاملة)</option>`;
  allTeachers.forEach(t => {
    roleSelect.innerHTML += `<option value="${t.username}">الأستاذ: ${t.name} (${t.subject || 'بدون مادة'})</option>`;
  });
  if (currentVal) roleSelect.value = currentVal;

  const teacherSelect = document.getElementById('new-subject-teacher');
  teacherSelect.innerHTML = '';
  allTeachers.forEach(t => {
    teacherSelect.innerHTML += `<option value="${t.username}">${t.name} (${t.subject || ''})</option>`;
  });

  updateAllowedSubjectsDropdown();
}

function handleRoleChange() {
  const role = document.getElementById('current-user-role').value;
  document.getElementById('admin-subject-manager').style.display = (role === 'admin') ? 'block' : 'none';
  updateAllowedSubjectsDropdown();
  renderGradesTable();
}

function updateAllowedSubjectsDropdown() {
  const role = document.getElementById('current-user-role').value;
  const subSelect = document.getElementById('filter-grade-subject');
  subSelect.innerHTML = '';

  let allowedSubjects = allSubjects;
  if (role !== 'admin') {
    allowedSubjects = allSubjects.filter(sub => sub.teacher_username === role);
  }

  if (allowedSubjects.length === 0) {
    subSelect.innerHTML = `<option value="">لا توجد مواد مسندة لك</option>`;
    return;
  }

  allowedSubjects.forEach(sub => {
    subSelect.innerHTML += `<option value="${sub.subject_name}">${sub.subject_name} (${sub.stage_name})</option>`;
  });
}

async function addSubject() {
  const name = document.getElementById('new-subject-name').value.trim();
  const stage = document.getElementById('new-subject-stage').value;
  const teacherUser = document.getElementById('new-subject-teacher').value;

  if (!name) return alert('أدخل اسم المادة الدراسية');
  await supabaseClient.from('subjects').insert([{ subject_name: name, stage_name: stage, teacher_username: teacherUser }]);
  document.getElementById('new-subject-name').value = '';
  await refreshAllData();
}

function renderGradesTable() {
  const role = document.getElementById('current-user-role').value;
  const selectedSubject = document.getElementById('filter-grade-subject').value;
  const stageFilter = document.getElementById('filter-grade-stage').value;
  const sectionFilter = document.getElementById('filter-grade-section').value;
  const tbody = document.getElementById('grades-tbody');
  tbody.innerHTML = '';

  if (!selectedSubject) return;

  let teacherObj = null;
  if (role !== 'admin') {
    teacherObj = allTeachers.find(t => t.username === role);
  }

  const filteredStudents = allStudents.filter(st => {
    const matchStage = stageFilter === 'all' || st.stage === stageFilter;
    const matchSec = sectionFilter === 'all' || st.section === sectionFilter;
    
    if (teacherObj && teacherObj.stage_section && teacherObj.stage_section !== 'غير محدد') {
      const allowedStage = teacherObj.stage_section.includes(st.stage);
      const allowedSection = !teacherObj.stage_section.includes('شعبة') || teacherObj.stage_section.includes(st.section);
      return matchStage && matchSec && allowedStage && allowedSection;
    }
    return matchStage && matchSec;
  });

  filteredStudents.forEach(st => {
    const currentGrade = (st.grades && st.grades[selectedSubject] !== undefined) ? st.grades[selectedSubject] : '';
    tbody.innerHTML += `
      <tr>
        <td>${st.full_name}</td>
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
  await supabaseClient.from('students').update({ grades: updatedGrades }).eq('id', studentId);
  st.grades = updatedGrades;
}

// ========================================================
// 9. التصدير (PDF / Word / Excel) والطباعة بالخصوصية
// ========================================================
function getActiveTableElement() {
  if (currentActiveTab === 'students-tab') return document.getElementById('students-table');
  if (currentActiveTab === 'sections-tab') return document.getElementById('audit-table');
  if (currentActiveTab === 'subjects-tab') return document.getElementById('grades-table');
  return document.getElementById('teachers-cards-container');
}

function exportCurrentTable(format) {
  const element = getActiveTableElement();
  if (!element) return;

  if (format === 'excel') {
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

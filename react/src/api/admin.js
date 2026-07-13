import { api } from './Http'

export const adminApi = {
  // 사용자 관리
  getUsers:        () => api.get('/admin/users').then(r => r.data),
  getUserDetail:   (u_email) => api.get(`/admin/users/${u_email}`).then(r => r.data),
  addUser:         (uvo) => api.post('/admin/users', uvo).then(r => r.data),
  updateUserRole:  (uvo) => api.patch('/admin/users/role', uvo).then(r => r.data),
  updateUserPlan:  (uvo) => api.patch('/admin/users/plan', uvo).then(r => r.data),
  toggleUserLock:  (u_email) => api.patch(`/admin/users/${u_email}/lock`).then(r => r.data),
  deleteUser:      (u_email) => api.delete(`/admin/users/${u_email}`).then(r => r.data),
  getUserCameras:  (u_id) => api.get(`/admin/users/${u_id}/cctv`).then(r => r.data),
  checkUserEmail:  (u_email) => api.post('/admin/users/check-email', { u_email }).then(r => r.data),

  // 회사 관리
  getCompanies:      () => api.get('/admin/companies').then(r => r.data),
  getCompanyUsers:   (cmp_id) => api.get(`/admin/companies/${cmp_id}/users`).then(r => r.data),
  getCompanyCameras: (cmp_id) => api.get(`/admin/companies/${cmp_id}/cctv`).then(r => r.data),
  addCompany:        (cvo) => api.post('/admin/companies', cvo).then(r => r.data),
  checkCompanyEmail:          (cmp_email) => api.post('/admin/companies/check-email', { cmp_email }).then(r => r.data),
  checkCompanyBusinessNumber: (cmp_business_number) => api.post('/admin/companies/check-business-number', { cmp_business_number }).then(r => r.data),
  approveCompany:    (cmp_id) => api.patch(`/admin/companies/${cmp_id}/approve`).then(r => r.data),
  toggleCompanyLock: (cmp_id) => api.patch(`/admin/companies/${cmp_id}/lock`).then(r => r.data),
  deleteCompany:     (cmp_id) => api.delete(`/admin/companies/${cmp_id}`).then(r => r.data),
  changeCompanyPlan: (cmp_id, cmp_plan) => api.patch('/admin/companies/plan', { cmp_id, cmp_plan }).then(r => r.data),

  // 로그인 이력
  getLoginHistory:       () => api.get('/admin/history').then(r => r.data),
  getLoginHistoryByUser: (u_email) => api.get(`/admin/history/${u_email}`).then(r => r.data),

  // 감사 로그
  getAuditLog:       () => api.get('/admin/audit').then(r => r.data),
  getAuditLogByUser: (u_email) => api.get(`/admin/audit/${u_email}`).then(r => r.data),
  addAuditLog:       (alvo) => api.post('/admin/audit', alvo).then(r => r.data),

  // 권한 관리
  getAuthority:    () => api.get('/admin/authority').then(r => r.data),
  updateAuthority: (auList) => api.put('/admin/authority', auList).then(r => r.data),

  // 보안 설정
  getSecuritySettings:   () => api.get('/admin/security').then(r => r.data),
  updateSecuritySetting: (ssvo) => api.put('/admin/security', ssvo).then(r => r.data),
  addSecuritySetting:    (ssvo) => api.post('/admin/security', ssvo).then(r => r.data),
  deleteSecuritySetting: (ss_id) => api.delete(`/admin/security/${ss_id}`).then(r => r.data),

  // 약관 관리
  getTermsList:  () => api.get('/admin/terms').then(r => r.data),
  getTermDetail: (t_id) => api.get(`/admin/terms/${t_id}`).then(r => r.data),
  addTerm:       (tvo) => api.post('/admin/terms', tvo).then(r => r.data),
  updateTerm:    (tvo) => api.put('/admin/terms', tvo).then(r => r.data),
  publishTerm:   (t_id) => api.patch(`/admin/terms/${t_id}/publish`).then(r => r.data),
  deleteTerm:    (t_id) => api.delete(`/admin/terms/${t_id}`).then(r => r.data),

  // 관리자 계정 관리
  getAdmins:         () => api.get('/admin/admins').then(r => r.data),
  addAdmin:          (uvo) => api.post('/admin/admins', uvo).then(r => r.data),
  toggleAdminLock:   (u_email) => api.patch(`/admin/admins/${u_email}/lock`).then(r => r.data),
  deleteAdmin:       (u_email) => api.delete(`/admin/admins/${u_email}`).then(r => r.data),

  // Q&A 관리
  getQnAList:     () => api.get('/admin/qna').then(r => r.data),
  getQnADetail:   (qa_id) => api.get(`/admin/qna/${qa_id}`).then(r => r.data),
  saveQnAAnswer:  (qavo) => api.post('/admin/qna/answer', qavo).then(r => r.data),
  getQnAAiDraft:  (qa_id, source = 'local') => api.get(`/admin/qna/${qa_id}/ai-draft`, { params: { source } }).then(r => r.data),

  // 공지 관리
  getNoticeList: () => api.get('/admin/notice').then(r => r.data),
  addNotice:     (novo) => api.post('/admin/notice', novo).then(r => r.data),
  saveNotice:    (novo) => api.post('/admin/notice/save', novo).then(r => r.data),
  updateNotice:  (novo) => api.put('/admin/notice', novo).then(r => r.data),
  toggleNoticeTop: (no_id, no_top) => api.patch(`/admin/notice/${no_id}/top`, null, { params: { no_top } }).then(r => r.data),
  deleteNotice:  (no_id) => api.delete(`/admin/notice/${no_id}`).then(r => r.data),
}

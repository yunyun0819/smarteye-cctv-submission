const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080'

// 백엔드가 반환하는 "/uploads/..." 상대경로를 절대 URL로 변환 (외부 URL이면 그대로)
export const resolveImageUrl = (url) => (!url || /^https?:\/\//.test(url)) ? url : `${BASE_URL}${url}`

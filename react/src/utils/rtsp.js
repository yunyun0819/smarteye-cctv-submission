// RTSP URL에서 IP와 포트를 화면 표시용으로 파싱 (DB에는 rtsp 원본 문자열만 저장됨)
// rtsp://admin:1234@192.168.1.101:554/stream → { ip: '192.168.1.101', port: 554 }
export function parseRtspUrl(url) {
  try {
    const match = url.match(/^(?:rtsp|rtsps|https?):\/\/(?:[^@]+@)?([^:/?#]+)(?::(\d+))?/)
    if (match) {
      const defaultPort = url.startsWith('rtsp') ? 554 : 8080
      return { ip: match[1], port: match[2] ? parseInt(match[2]) : defaultPort }
    }
  } catch {
    // 파싱 실패 시 기본값으로 폴백
  }
  return { ip: '', port: 554 }
}

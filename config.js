// 서버 설정
const config = {
  SERVER_URL: 'https://sdt-ad.xyz',
  API_URL: 'https://sdt-ad.xyz/api',
  SOCKET_URL: 'https://sdt-ad.xyz'
};

// Node.js 환경과 브라우저 환경 모두 지원
if (typeof module !== 'undefined' && module.exports) {
  module.exports = config;
}

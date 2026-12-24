// 글을 파일로 받기 (브라우저의 다운로드 폴더로 간다)
export function saveFile(name, text) {
  // 안드로이드 앱(android/) 안에서는 앱이 대신 저장한다
  if (window.CheerCupApp) {
    window.CheerCupApp.saveFile(name, text);
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

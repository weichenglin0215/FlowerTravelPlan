# 在開發環境
## 安全考量
現代瀏覽器基於安全考量，不允許直接透過雙擊檔案（file:// 協定）來執行 ES Modules (type="module")。

要解決這個問題，你需要透過一個本地伺服器 (Local Server) 來開啟你的網頁。

解決方案：使用 npx http-server
請在你的終端機（直接使用antigravity的PowerShell）執行以下指令：

powershell
npx http-server
執行後，你會看到類似這樣的訊息：

text
Available on:
  http://127.0.0.1:8080
  http://192.168.x.x:8080
接下來：

請按住 Ctrl 並點擊連結，或在瀏覽器網址列輸入 http://127.0.0.1:8080。
這樣你的 main.js 和 supabase.js 就能正常載入，不再會出現 CORS 錯誤。






# 在外部環境
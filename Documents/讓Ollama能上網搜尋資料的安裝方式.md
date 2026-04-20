# 讓Ollama能上網搜尋資料的安裝方式 (Windows 11 完整調整版安裝步驟)

## 安裝 Docker Desktop（一定要！）
- 去 https://www.docker.com/products/docker-desktop/ 下載並安裝。
- 安裝完後務必重開機。
- 開啟 Docker Desktop，確認它在跑（右下角有小鯨魚圖示）。

### 重新開機之後可能會跳出更新視窗，請安心更新
安裝 Docker Desktop 時很常見的正常提示！
Windows 11 需要 WSL（Windows Subsystem for Linux） 最新版本才能跑 Docker Desktop。你現在只要按照下面步驟做就好，非常簡單。
正確處理方式（一步一步來）

1. 以系統管理員身分開啟 PowerShell
（重要！右鍵點 PowerShell →「以系統管理員身分執行」）
輸入下面這一行指令，按 Enter：
```PowerShell
wsl.exe --update
```
等待更新完成
它會自動下載並安裝最新版本（可能需要 1~3 分鐘）。
看到「更新完成」或回到命令提示符就表示成功。

2. 重啟電腦（強烈建議）
更新完後一定要重開機，讓 WSL 新版本生效。
3. 重新開啟 Docker Desktop
重開機後，打開 Docker Desktop，看看是否還跳這個視窗。

### 建立Docker帳號，第一次會被要求
- 我使用google 帳號登入，並建立名稱 weichenglin0215
- 建立帳號後，會看到Docker Desktop視窗正常顯示

## 確認 Ollama 正在運行
- 如果你原本是用 Windows 原生 Ollama（推薦），確保它在背景運行（ollama serve 或桌面版自動啟動）。
- 測試：瀏覽器打 http://localhost:11434 應該有回應。

**以「系統管理員身分」開啟 PowerShell（很重要！）**

# 步驟 1：安裝 Open WebUI（改用 D:\open-webui）
## 在 PowerShell 直接複製下面全部指令一次執行：
```PowerShell
docker run -d `
  -p 3000:8080 `
  -v "D:\open-webui:/app/backend/data" `
  -e OLLAMA_API_BASE_URL=http://host.docker.internal:11434 `
  --name open-webui `
  --restart always `
  ghcr.io/open-webui/open-webui:main
```
### 完成後：
- 瀏覽器輸入 http://localhost:3000
- 一開始有點慢，耐心等一下啟動
- 第一次會要你註冊管理員帳號
- 然後就出現一個類似AI對話的視窗，左上角可以選擇AI大模型 gemma4，可以隨意問問。


# 步驟 2：安裝 SearXNG（安裝在 D:\searxng-docker）
全新安裝 SearXNG（推薦方式）
## 請以系統管理員身分開啟 PowerShell，然後一次執行以下指令：
```PowerShell
# 1. 切換到 D 槽並建立資料夾
cd D:\
mkdir searxng-docker
cd searxng-docker

# 2. 建立 core-config 資料夾
mkdir core-config -Force

# 3. 下載 docker-compose.yml（PowerShell 版本）
Invoke-WebRequest -Uri "https://raw.githubusercontent.com/searxng/searxng/master/container/docker-compose.yml" -OutFile "docker-compose.yml"

# 4. 下載 .env.example
Invoke-WebRequest -Uri "https://raw.githubusercontent.com/searxng/searxng/master/container/.env.example" -OutFile ".env.example"

# 5. 複製成 .env 檔
copy .env.example .env
```

## 重要設定修改
**注意以下文件只能用notepad++編輯，千萬不能用記事本編輯，不然yaml格式會跑掉造成錯誤**
**儲存格式一定要UTF8(No BOM)，否則會出錯**
1. 修改 .env 檔案（用notepad++開啟 D:\searxng-docker\.env）把以下幾行改成這樣：

SEARXNG_HOSTNAME=localhost
SEARXNG_PORT=8080

2. 修改 docker-compose.yml（用記事本開啟）
把 ports 那一段改成下面這樣（移除 127.0.0.1，讓 Windows 可以外部存取）：
```YAML
  ports:
    - "8080:8080"
```

3. 建立並修改 settings.yml（讓 Open WebUI 能用 JSON）
在 D:\searxng-docker\core-config\ 資料夾裡建立新檔案 settings.yml，內容貼上以下：
```YAML
use_default_settings: true

general:
  instance_name: "my SearXNG"
  debug: false

server:
  port: 8080
  bind_address: "0.0.0.0"
  secret_key: "random_long_key_please_change_me_1234567890abcdef"

ui:
  static_use_hash: true

# 重要！一定要加這一段才能讓 Open WebUI 使用
formats:
  - html
  - json
```

## 啟動 SearXNG
- 在 PowerShell（路徑要在 D:\searxng-docker）執行：
```PowerShell
docker compose up -d
```
- 等 15~30 秒後，瀏覽器打開測試：
http://localhost:8080
如果看到搜尋頁面就成功了！

# 在 Open WebUI 的設定

Searxng Query URL 請填：
http://host.docker.internal:8080/search?q=<query>

其他設定跟之前一樣。

# 5：在 Open WebUI 設定搜尋引擎

- 打開 http://localhost:3000
- 預設是中文介面，會不容易找到相對選單，請改回英文介面去做好以下設定，再改回中文介面。
- 點右上角你的頭像 → Admin Panel → Settings → Web Search
- 設定如下：
    1. Enable Web Search：開啟
    2. Web Search Engine：選 searxng
    3. Searxng Query URL：填入
    ```
    http://host.docker.internal:8080/search?q=<query>
    ```
    4. Search Result Count：設 8
- 點 Save


# 最後測試
- 在 Open WebUI 的聊天視窗：
1. 點輸入框旁邊的「工具」圖示，展開後會看到 Web Search。
2. 打開 Web Search
3. 輸入「今天台北天氣」測試看看


# 完成！
- 現在你有兩個資料夾：
D:\open-webui → Open WebUI 的資料
D:\searxng-docker → SearXNG 的程式

# 重新開機之後，如何啟動Ollama 上網搜尋功能
以下是 電腦重新開機後，你要如何快速啟動所有服務，讓 OLLAMA + Open WebUI + SearXNG 全部正常運行，讓 gemma4 可以順暢上網搜尋。

推薦日常啟動流程（最簡單版）
每次開機後，依照以下順序執行：
1. 啟動 Ollama（最優先）
Windows 原生 Ollama 通常會自動啟動（如果有設定開機自啟）。
你可以檢查：

工作列右下角有沒有 Ollama 小圖示
或直接在瀏覽器輸入 http://localhost:11434 看是否有反應

如果沒自動啟動，手動執行：
PowerShellollama serve
（或直接點桌面上的 Ollama 程式）

2. 啟動 SearXNG（重要！）
PowerShellcd D:\searxng-docker
docker compose up -d

3. 啟動 Open WebUI
PowerShelldocker start open-webui

完整一鍵啟動腳本（強烈建議）
我幫你做一個方便的腳本，以後只要雙擊就能全部啟動。

在 D:\ 建立一個新文字檔，命名為 Start-AI-Ollama-Web-Search.bat
**記得以ANSI格式儲存，才能夠在CMD中顯示正常中文。**
右鍵該檔案 → 編輯，貼入以下內容：

bat@echo off
echo ========================================
echo     啟動 OLLAMA + Open WebUI + SearXNG
echo ========================================

echo [1/3] 啟動 SearXNG...
cd /d D:\searxng-docker
docker compose up -d

echo [2/3] 啟動 Open WebUI...
docker start open-webui

echo [3/3] 全部啟動完成！
echo.
echo Open WebUI 請開啟: http://localhost:3000
echo SearXNG 測試: http://localhost:8080
pause

以後每次開機後，直接雙擊 D:\Start-AI-Ollama-Web-Search.bat 即可。


進階：設定開機自動啟動（推薦）
如果你不想每次都手動執行，可以設定自動啟動：

把上面的 Start-AI.bat 複製一份到以下位置：
按 Win + R，輸入 shell:startup，按 Enter
把 Start-AI.bat 的捷徑 放到這個資料夾裡

這樣 Windows 開機後就會自動執行（可能會跳一下黑窗）。


日常使用流程

開機 → 雙擊 Start-AI.bat
等 20~30 秒
開啟瀏覽器 → http://localhost:3000
登入 Open WebUI
開始聊天時，記得開啟 Web Search（輸入框旁邊的工具圖示）


小提醒：

關機前可以執行 docker compose down 關閉 SearXNG（可選）
下次如果想更新模型，直接在 Open WebUI 裡下載即可
gemma4 現在應該已經可以正常呼叫 SearXNG 搜尋了
/**
 * pdf.js — html2pdf.js 匯出行程 PDF
 *
 * 依賴：plan.html 已透過 CDN 載入 html2pdf.bundle.min.js
 */

/**
 * 匯出行程頁為 PDF
 * @param {string} filename - 不含副檔名的檔名
 */
export function exportPDF(filename = '旅遊行程') {
  const element = document.getElementById('trip-content');
  if (!element) {
    console.error('[pdf.js] 找不到 #trip-content 元素');
    return;
  }

  if (typeof html2pdf === 'undefined') {
    alert('PDF 匯出套件尚未載入，請稍後再試。');
    return;
  }

  const safeFilename = filename.replace(/[\\/:*?"<>|]/g, '_');

  const opt = {
    margin:       [12, 10, 12, 10],  // mm
    filename:     `${safeFilename}.pdf`,
    image:        { type: 'jpeg', quality: 0.95 },
    html2canvas:  {
      scale: 2,
      useCORS: true,
      backgroundColor: '#151721',
    },
    jsPDF: {
      unit: 'mm',
      format: 'a4',
      orientation: 'portrait',
    },
    pagebreak: { mode: ['avoid-all', 'css', 'legacy'] },
  };

  html2pdf()
    .set(opt)
    .from(element)
    .save()
    .catch(err => {
      console.error('[pdf.js]', err);
      alert('PDF 匯出失敗：' + err.message);
    });
}

// Count each blocked row once: rejection, then technical evidence, then review.
// Timer rows require a current comparison image, not a passing pixel comparison.
export function releaseStatusMessage(rows, label, { timer = false } = {}) {
  const needsVisual = row => timer ? row.visual === 'chưa chạy' : row.visual !== 'đạt';
  const technicalRows = rows.filter(row => row.review !== 'từ chối' && (needsVisual(row) || row.e2e !== 'đạt'));
  const missingVisual = technicalRows.filter(needsVisual).length;
  const missingE2e = technicalRows.filter(row => row.e2e !== 'đạt').length;
  const awaitingReview = rows.filter(row => row.review !== 'đã duyệt' && row.review !== 'từ chối' && !needsVisual(row) && row.e2e === 'đạt').length;
  const rejected = rows.filter(row => row.review === 'từ chối').length;
  return `${label}: ${technicalRows.length} dòng chưa đủ kỹ thuật (${missingVisual} ${timer ? 'thiếu ảnh đối chiếu' : 'chưa đạt so sánh ảnh'}, ${missingE2e} chưa có E2E được kiểm chứng); ${awaitingReview} dòng đủ kỹ thuật, chờ duyệt bằng mắt; ${rejected} dòng bị từ chối`;
}

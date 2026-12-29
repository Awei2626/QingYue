// Preserve the response contract expected by the legacy dialogs.
async function offlineResponse(..._args) {
  return {
    code: 503,
    data: /** @type {any} */ (null),
    msg: '轻阅本地版未启用此在线服务',
    done: true
  };
}
export class ReaderRequest {
  constructor(..._args) {}
  analyzeBookTitle = offlineResponse;
  analyzeText = offlineResponse;
  detectLanguage = offlineResponse;
  getAnswerFetch = offlineResponse;
  getBatchTrans = offlineResponse;
  getBookMetadata = offlineResponse;
  getDictionary = offlineResponse;
  getDictionaryFetch = offlineResponse;
  getOcrResult = offlineResponse;
  getOcrResultV2 = offlineResponse;
  getSplitSentence = offlineResponse;
  getTransFetch = offlineResponse;
  getTTSAudio = offlineResponse;
}
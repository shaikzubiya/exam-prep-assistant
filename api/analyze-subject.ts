import { handleAnalyzeSubject, type ApiRequest, type ApiResponse } from "./_handlers.js";

export default async function handler(req: ApiRequest, res: ApiResponse) {
  await handleAnalyzeSubject(req, res);
}

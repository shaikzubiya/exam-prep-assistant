import { handleGeneratePracticeTest, type ApiRequest, type ApiResponse } from "./_handlers.js";

export default async function handler(req: ApiRequest, res: ApiResponse) {
  await handleGeneratePracticeTest(req, res);
}

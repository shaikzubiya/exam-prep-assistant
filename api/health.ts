import { handleHealth, type ApiRequest, type ApiResponse } from "./_handlers.js";

export default function handler(req: ApiRequest, res: ApiResponse) {
  handleHealth(req, res);
}

// Entry point on Vercel: every /api/... request is handled by the Express app.
import app, { handleError } from '../server/src/app.js';

app.use(handleError);
export default app;

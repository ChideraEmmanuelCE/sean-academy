const handlers = {
  "auth": require("./_routes/auth.js"),
  "health": require("./_routes/health.js"),
  "operations/actions": require("./_routes/operations-actions.js"),
  "operations/data": require("./_routes/operations-data.js"),
  "operations/wallet": require("./_routes/operations-wallet.js"),
  "paystack/initialize": require("./_routes/paystack-initialize.js"),
  "paystack/verify": require("./_routes/paystack-verify.js"),
  "student/actions": require("./_routes/student-actions.js"),
  "student/data": require("./_routes/student-data.js"),
  "teacher/actions": require("./_routes/teacher-actions.js"),
  "teacher/data": require("./_routes/teacher-data.js"),
  "teacher/register": require("./_routes/teacher-register.js"),
  "tutor-application": require("./_routes/tutor-application.js")
};
module.exports = async function(req, res) {
  const pathname = String(req.url || "").split("?")[0].replace(/^\/api\//, "").replace(/\/$/, "");
  const action = pathname.startsWith("auth/") ? pathname.slice(5) : "";
  const key = action ? "auth" : pathname;
  const handler = handlers[key];
  if (!handler) {
    res.statusCode = 404;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.end(JSON.stringify({ error: "API endpoint not found." }));
  }
  if (action) req.query = { ...(req.query || {}), action };
  return handler(req, res);
};

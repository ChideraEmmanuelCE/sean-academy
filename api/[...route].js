const routes = {
  "auth": "./auth/[action].js",
  "health": "./health.js",
  "operations/actions": "./operations/actions.js",
  "operations/data": "./operations/data.js",
  "operations/wallet": "./operations/wallet.js",
  "paystack/initialize": "./paystack/initialize.js",
  "paystack/verify": "./paystack/verify.js",
  "student/actions": "./student/actions.js",
  "student/data": "./student/data.js",
  "teacher/actions": "./teacher/actions.js",
  "teacher/data": "./teacher/data.js",
  "teacher/register": "./teacher/register.js",
  "tutor-application": "./tutor-application.js"
};
module.exports = async function(req, res) {
  const pathname = String(req.url || "").split("?")[0].replace(/^\\/api\\//, "").replace(/\\/$/, "");
  const action = pathname.startsWith("auth/") ? pathname.slice(5) : "";
  const key = action ? "auth" : pathname;
  const target = routes[key];
  if (!target) {
    res.statusCode = 404;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.end(JSON.stringify({ error: "API endpoint not found." }));
  }
  if (action) req.query = { ...(req.query || {}), action };
  return require(target)(req, res);
};

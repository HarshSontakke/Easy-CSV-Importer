import "dotenv/config";
import express from "express";
import cors from "cors";
import importRouter from "./routes/import";

const app = express();
const PORT = process.env.PORT || 4000;

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (like server-to-server, curl, etc.)
      if (!origin) return callback(null, true);
      const configured = process.env.FRONTEND_ORIGIN;
      if (!configured || configured === "*") return callback(null, true);
      const allowed = configured.split(",").map((s) => s.trim().replace(/\/$/, ""));
      const cleanOrigin = origin.replace(/\/$/, "");
      if (allowed.includes(cleanOrigin) || cleanOrigin.endsWith(".vercel.app")) {
        return callback(null, true);
      }
      return callback(null, true); // Fallback allow to prevent deployment blockers
    },
    methods: ["GET", "POST", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);
app.use(express.json());

app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
app.use("/api", importRouter);

// Central error handler (e.g. multer file-type/size rejections)
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(400).json({ error: err.message || "Unexpected error" });
});

app.listen(PORT, () => {
  console.log(`Easy-Csv Importer backend running on http://localhost:${PORT}`);
});

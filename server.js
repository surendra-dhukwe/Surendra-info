
require("dotenv").config();

const dns = require("dns");

// DNS workaround for local development
if (!process.env.VERCEL) {
  dns.setServers(["8.8.8.8", "1.1.1.1"]);
}

const express = require("express");
const mongoose = require("mongoose");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");
const cookieParser = require("cookie-parser");
const jwt = require("jsonwebtoken");
const rateLimit = require("express-rate-limit");
const sanitizeHtml = require("sanitize-html");
const cloudinary = require("cloudinary").v2;

const app = express();

const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET;
const IS_VERCEL = !!process.env.VERCEL;
const IS_PRODUCTION =
  IS_VERCEL || process.env.NODE_ENV === "production";

app.disable("x-powered-by");
app.set("trust proxy", 1);

if (!JWT_SECRET || JWT_SECRET.length < 32) {
  console.warn("WARNING: JWT_SECRET must be at least 32 characters.");
}

// --------------------------------------------------
// CLOUDINARY
// --------------------------------------------------

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true
});

function cloudinaryReady() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
  );
}

function requireCloudinary(req, res, next) {
  if (!cloudinaryReady()) {
    return res.status(503).json({
      error: "Cloudinary is not configured. Check environment variables."
    });
  }

  next();
}

// --------------------------------------------------
// EXPRESS MIDDLEWARE
// --------------------------------------------------

app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true, limit: "2mb" }));
app.use(cookieParser());

const publicDir = path.join(__dirname, "public");

if (!IS_VERCEL) {
  app.use(express.static(publicDir));

  app.use(
    "/uploads",
    express.static(path.join(__dirname, "uploads"))
  );
}

// --------------------------------------------------
// DATABASE
// --------------------------------------------------

let dbPromise = null;

mongoose.connection.on("connected", () => {
  console.log("MongoDB connected successfully");
});

mongoose.connection.on("disconnected", () => {
  console.log("MongoDB disconnected");
});

mongoose.connection.on("error", (err) => {
  console.error("MongoDB error:", err.message);
});

async function connectDB() {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is missing.");
  }

  if (dbPromise) {
    return dbPromise;
  }

  dbPromise = mongoose.connect(process.env.MONGODB_URI, {
    serverSelectionTimeoutMS: 20000,
    connectTimeoutMS: 20000,
    socketTimeoutMS: 45000,
    maxPoolSize: 10,
    minPoolSize: 0
  })
    .then(() => mongoose.connection)
    .catch((err) => {
      dbPromise = null;
      console.error("MongoDB connection failed:", err.message);
      throw err;
    });

  return dbPromise;
}

// --------------------------------------------------
// HEALTH CHECK
// --------------------------------------------------

app.get("/api/health", (req, res) => {
  res.json({
    ok: true,
    app: "Surendra-info",
    database:
      mongoose.connection.readyState === 1
        ? "connected"
        : "disconnected",
    cloudinary: cloudinaryReady()
      ? "configured"
      : "missing"
  });
});

// --------------------------------------------------
// DATABASE MIDDLEWARE
// --------------------------------------------------

app.use("/api", async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    console.error("Database middleware error:", err.message);

    res.status(503).json({
      error: "Database connection unavailable. Please try again."
    });
  }
});

// --------------------------------------------------
// PROFILE MODEL
// --------------------------------------------------

const profileSchema = new mongoose.Schema({
  name: { type: String, default: "" },
  role: { type: String, default: "" },
  tagline: { type: String, default: "" },
  about: { type: String, default: "" },

  phone: { type: String, default: "" },
  whatsapp: { type: String, default: "" },
  email: { type: String, default: "" },
  github: { type: String, default: "" },
  location: { type: String, default: "" },

  photo: { type: String, default: "" },
  websitePhoto: { type: String, default: "" },
  websiteUrl: { type: String, default: "" },
  websiteCaption: { type: String, default: "" },

  skills: [{ type: String }],

  experience: [{
    title: String,
    company: String,
    period: String,
    description: String
  }],

  education: [{
    degree: String,
    institute: String,
    year: String,
    details: String
  }],

  projects: [{
    title: String,
    description: String,
    url: String,
    image: String
  }]

}, { timestamps: true });

const Profile =
  mongoose.models.Profile ||
  mongoose.model("Profile", profileSchema);

// --------------------------------------------------
// SANITIZATION
// --------------------------------------------------

function cleanRichText(value = "") {
  return sanitizeHtml(String(value), {
    allowedTags: [
      "b", "strong", "i", "em", "u",
      "p", "br", "ul", "ol", "li", "a"
    ],

    allowedAttributes: {
      a: ["href", "target", "rel"]
    },

    allowedSchemes: ["http", "https", "mailto"],

    transformTags: {
      a: sanitizeHtml.simpleTransform("a", {
        target: "_blank",
        rel: "noopener noreferrer"
      })
    }
  });
}

function textValue(value, max = 2000) {
  return typeof value === "string"
    ? value.trim().slice(0, max)
    : "";
}

// --------------------------------------------------
// AUTHENTICATION
// --------------------------------------------------

function auth(req, res, next) {
  if (!JWT_SECRET || JWT_SECRET.length < 32) {
    return res.status(503).json({
      error: "Authentication is not configured."
    });
  }

  const token = req.cookies.admin_token;

  if (!token) {
    return res.status(401).json({
      error: "Please sign in again."
    });
  }

  try {
    const data = jwt.verify(token, JWT_SECRET);

    if (data.role !== "admin") {
      throw new Error("Invalid role");
    }

    next();

  } catch (err) {
    res.clearCookie("admin_token", {
      httpOnly: true,
      sameSite: "strict",
      secure: IS_PRODUCTION,
      path: "/"
    });

    return res.status(401).json({
      error: "Session expired. Please sign in again."
    });
  }
}

// --------------------------------------------------
// LOGIN RATE LIMIT
// --------------------------------------------------

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: true,
  legacyHeaders: false,

  message: {
    error: "Too many attempts. Please wait 15 minutes."
  }
});

// --------------------------------------------------
// PUBLIC PROFILE API
// --------------------------------------------------

app.get("/api/profile", async (req, res) => {
  try {
    let profile = await Profile.findOne().lean();

    if (!profile) {
      profile = await Profile.create({});
      profile = profile.toObject();
    }

    res.set("Cache-Control", "no-store");

    res.json({
      name: profile.name,
      role: profile.role,
      tagline: profile.tagline,
      about: profile.about,

      phone: profile.phone,
      whatsapp: profile.whatsapp,
      email: profile.email,
      github: profile.github,
      location: profile.location,

      photo: profile.photo,
      websitePhoto: profile.websitePhoto,
      websiteUrl: profile.websiteUrl,
      websiteCaption: profile.websiteCaption,

      skills: profile.skills || [],
      experience: profile.experience || [],
      education: profile.education || [],
      projects: profile.projects || []
    });

  } catch (err) {
    console.error("Profile load error:", err.message);

    res.status(500).json({
      error: "Could not load portfolio."
    });
  }
});

// --------------------------------------------------
// ADMIN LOGIN
// --------------------------------------------------

app.post("/api/login", loginLimiter, async (req, res) => {
  try {
    const password = String(req.body.password || "");
    const configured = process.env.ADMIN_PASSWORD || "";

    if (!JWT_SECRET || JWT_SECRET.length < 32) {
      return res.status(503).json({
        error: "Authentication is not configured."
      });
    }

    const passwordBuffer = Buffer.from(password);
    const configuredBuffer = Buffer.from(configured);

    const passwordMatches =
      configuredBuffer.length > 0 &&
      passwordBuffer.length === configuredBuffer.length &&
      crypto.timingSafeEqual(
        passwordBuffer,
        configuredBuffer
      );

    if (!passwordMatches) {
      return res.status(401).json({
        error: "Incorrect password."
      });
    }

    const token = jwt.sign(
      { role: "admin" },
      JWT_SECRET,
      { expiresIn: "2h" }
    );

    res.cookie("admin_token", token, {
      httpOnly: true,
      sameSite: "strict",
      secure: IS_PRODUCTION,
      maxAge: 2 * 60 * 60 * 1000,
      path: "/"
    });

    res.json({ ok: true });

  } catch (err) {
    console.error("Login error:", err.message);

    res.status(500).json({
      error: "Login failed."
    });
  }
});

// --------------------------------------------------
// LOGOUT
// --------------------------------------------------

app.post("/api/logout", (req, res) => {
  res.clearCookie("admin_token", {
    httpOnly: true,
    sameSite: "strict",
    secure: IS_PRODUCTION,
    path: "/"
  });

  res.json({ ok: true });
});

// --------------------------------------------------
// AUTH CHECK
// --------------------------------------------------

app.get("/api/auth", auth, (req, res) => {
  res.json({ ok: true });
});

// --------------------------------------------------
// PRIVATE RESUME DATA API
// --------------------------------------------------

app.get("/api/resume", auth, async (req, res) => {
  try {
    const profile = await Profile.findOne().lean();

    if (!profile) {
      return res.status(404).json({
        error: "Profile data not found."
      });
    }

    res.set("Cache-Control", "no-store");

    res.json({
      ok: true,
      profile: {
        name: profile.name || "",
        role: profile.role || "",
        tagline: profile.tagline || "",
        about: profile.about || "",

        phone: profile.phone || "",
        whatsapp: profile.whatsapp || "",
        email: profile.email || "",
        github: profile.github || "",
        location: profile.location || "",

        skills: profile.skills || [],
        experience: profile.experience || [],
        education: profile.education || [],
        projects: profile.projects || [],

        updatedAt: profile.updatedAt || null
      }
    });

  } catch (err) {
    console.error("Resume data error:", err.message);

    res.status(500).json({
      error: "Could not load resume data."
    });
  }
});

// --------------------------------------------------
// IMAGE UPLOAD CONFIGURATION
// --------------------------------------------------

const upload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1
  },

  fileFilter: (req, file, cb) => {
    const allowed = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/gif"
    ];

    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(
        new Error(
          "Only JPG, PNG, WEBP or GIF images are allowed."
        )
      );
    }
  }
});

// --------------------------------------------------
// CLOUDINARY UPLOAD FUNCTION
// --------------------------------------------------

function uploadToCloudinary(buffer) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: "surendra-info",
        resource_type: "image"
      },

      (error, result) => {
        if (error) {
          return reject(error);
        }

        if (!result || !result.secure_url) {
          return reject(
            new Error("Cloudinary did not return an image URL.")
          );
        }

        resolve(result.secure_url);
      }
    );

    stream.end(buffer);
  });
}

// --------------------------------------------------
// IMAGE UPLOAD API
// --------------------------------------------------

app.post(
  "/api/upload",
  auth,
  requireCloudinary,
  upload.single("image"),

  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          error: "Choose an image first."
        });
      }

      const imageUrl = await uploadToCloudinary(
        req.file.buffer
      );

      res.json({
        ok: true,
        url: imageUrl
      });

    } catch (err) {
      console.error("Cloudinary upload error:", err.message);

      res.status(500).json({
        error: "Image upload failed. Check Cloudinary settings."
      });
    }
  }
);

// --------------------------------------------------
// SAVE / UPDATE PROFILE
// --------------------------------------------------

app.put("/api/profile", auth, async (req, res) => {
  try {
    const b = req.body || {};

    let profile = await Profile.findOne();

    if (!profile) {
      profile = new Profile();
    }

    const textFields = [
      "name",
      "role",
      "tagline",
      "phone",
      "whatsapp",
      "email",
      "github",
      "location",
      "photo",
      "websitePhoto",
      "websiteUrl",
      "websiteCaption"
    ];

    textFields.forEach((key) => {
      if (typeof b[key] === "string") {
        profile[key] = b[key].trim().slice(0, 2000);
      }
    });

    if (typeof b.about === "string") {
      profile.about = cleanRichText(b.about);
    }

    if (Array.isArray(b.skills)) {
      profile.skills = b.skills
        .filter(x => typeof x === "string")
        .slice(0, 40)
        .map(x => x.trim().slice(0, 80));
    }

    if (Array.isArray(b.experience)) {
      profile.experience = b.experience
        .slice(0, 30)
        .filter(x => x && typeof x === "object")
        .map(x => ({
          title: textValue(x.title, 150),
          company: textValue(x.company, 150),
          period: textValue(x.period, 100),
          description: cleanRichText(x.description || "")
        }));
    }

    if (Array.isArray(b.education)) {
      profile.education = b.education
        .slice(0, 20)
        .filter(x => x && typeof x === "object")
        .map(x => ({
          degree: textValue(x.degree, 150),
          institute: textValue(x.institute, 200),
          year: textValue(x.year, 80),
          details: cleanRichText(x.details || "")
        }));
    }

    if (Array.isArray(b.projects)) {
      profile.projects = b.projects
        .slice(0, 30)
        .filter(x => x && typeof x === "object")
        .map(x => ({
          title: textValue(x.title, 150),
          description: cleanRichText(x.description || ""),
          url: textValue(x.url, 1000),
          image: textValue(x.image, 1000)
        }));
    }

    await profile.save();

    res.json({
      ok: true,
      profile
    });

  } catch (err) {
    console.error("Profile save error:", err.message);

    res.status(500).json({
      error: "Could not save portfolio."
    });
  }
});

// --------------------------------------------------
// API NOT FOUND
// --------------------------------------------------

app.use("/api", (req, res) => {
  res.status(404).json({
    error: "API endpoint not found."
  });
});

// --------------------------------------------------
// ERROR HANDLER
// --------------------------------------------------

app.use((err, req, res, next) => {
  console.error("Request error:", err.message);

  if (err instanceof multer.MulterError) {
    return res.status(400).json({
      error:
        err.code === "LIMIT_FILE_SIZE"
          ? "Image size must be below 5 MB."
          : err.message
    });
  }

  if (err.message && err.message.includes("Only JPG")) {
    return res.status(400).json({
      error: err.message
    });
  }

  res.status(500).json({
    error: "Something went wrong."
  });
});

// --------------------------------------------------
// FRONTEND FALLBACK
// --------------------------------------------------

app.use((req, res, next) => {
  if (req.method !== "GET") {
    return next();
  }

  res.sendFile(
    path.join(publicDir, "index.html"),
    (err) => {
      if (err) next(err);
    }
  );
});

// --------------------------------------------------
// LOCAL SERVER / VERCEL
// --------------------------------------------------

if (!IS_VERCEL) {
  connectDB()
    .then(() => {
      console.log("Database ready");

      app.listen(PORT, () => {
        console.log(
          `Portfolio running at http://localhost:${PORT}`
        );
      });
    })
    .catch((err) => {
      console.error("MongoDB connection failed:", err.message);
      process.exit(1);
    });
}

module.exports = app;

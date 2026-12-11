import multer from "multer";

const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
    if (!file.mimetype.startsWith("image/")) {
        return cb(new Error("Only image files are allowed"), false);
    }
    cb(null, true);
};

export const upload = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: 5 * 1024 * 1024, // 5MB
    },
});

const applicationFileFilter = (req, file, cb) => {
    const allowedTypes = ["application/pdf", "image/jpeg", "image/png"];
    if (!allowedTypes.includes(file.mimetype)) {
        return cb(new Error("Documents must be PDF, JPG, or PNG files"), false);
    }
    cb(null, true);
};

export const applicationUpload = multer({
    storage,
    fileFilter: applicationFileFilter,
    limits: { fileSize: 5 * 1024 * 1024, files: 10 },
});
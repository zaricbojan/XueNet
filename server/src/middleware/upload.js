const multer = require('multer');
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const cloudinary = require('../config/cloudinary');

const storage = new CloudinaryStorage({
  cloudinary,
  params: async (req, file) => {
    let folder = 'xuenet/posts';
    let resourceType = 'auto';

    if (file.mimetype.startsWith('image/')) {
      folder = 'xuenet/images';
      resourceType = 'image';
    } else if (file.mimetype === 'application/pdf') {
      folder = 'xuenet/documents';
      resourceType = 'raw';
    } else {
      folder = 'xuenet/documents';
      resourceType = 'raw';
    }

    return {
      folder,
      resource_type: resourceType,
      allowed_formats: ['jpg', 'jpeg', 'png', 'pdf', 'docx'],
    };
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/jpg', 'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('File type not allowed. Use .jpg, .png, .pdf, or .docx'), false);
    }
  },
});

module.exports = upload;

import { Router } from 'express';
import multer from 'multer';
import * as scanController from '../controllers/ScannerController';

const router = Router();

// Configure multer for in-memory file storage
const storage = multer.memoryStorage();
const upload = multer({ 
    storage: storage,
    limits: { 
        fileSize: 5 * 1024 * 1024, // 5MB file size limit
        files: 1 // Only allow 1 file
    },
    fileFilter: (req, file, cb) => {
        console.log('Multer file filter - mimetype:', file.mimetype);
        if (file.mimetype === 'application/pdf') {
            cb(null, true);
        } else {
            console.log('File rejected - not a PDF');
            cb(new Error('Only PDF files are allowed!'));
        }
    }
});

router.post('/scan', upload.single('cv'), scanController.scanCv);
router.post('/rescan', scanController.rescanCv);


export default router;

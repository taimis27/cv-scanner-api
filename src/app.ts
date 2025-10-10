import express, { Application, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import apiRoutes from './routes/route';

dotenv.config();

const app: Application = express();

// --- Middlewares ---
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// --- Static Files ---
app.use(express.static(path.join(__dirname, '../public')));


// --- API Routes ---
app.get('/', (req: Request, res: Response) => {
    res.status(200).json({ message: 'CV Scanner API is running!' });
});

app.use('/api/v1', apiRoutes);


// --- Error Handling ---
// Robust error handler for different error types
app.use((err: any, req: Request, res: Response, next: NextFunction) => {
    // Log error with request context
    console.error(`[${new Date().toISOString()}] Error on ${req.method} ${req.path}:`, {
        message: err.message,
        stack: err.stack,
        body: req.body,
        query: req.query,
        params: req.params
    });

    // Handle specific error types
    if (err.name === 'ValidationError') {
        return res.status(400).json({
            message: 'Validation failed',
            error: err.message,
            details: err.details || null
        });
    }

    if (err.name === 'CastError') {
        return res.status(400).json({
            message: 'Invalid data format',
            error: 'Invalid ID or data type provided'
        });
    }

    if (err.code === 11000) {
        return res.status(409).json({
            message: 'Duplicate entry',
            error: 'Resource already exists'
        });
    }

    if (err.name === 'JsonWebTokenError') {
        return res.status(401).json({
            message: 'Invalid token',
            error: 'Authentication failed'
        });
    }

    if (err.name === 'TokenExpiredError') {
        return res.status(401).json({
            message: 'Token expired',
            error: 'Please login again'
        });
    }

    if (err.name === 'MulterError') {
        return res.status(400).json({
            message: 'File upload error',
            error: err.message
        });
    }

    // Handle Firebase/Firestore errors
    if (
        typeof err.code === 'string' &&
        (err.code.startsWith('firebase/') || err.code.startsWith('firestore/'))
      ) {
        return res.status(400).json({
          message: 'Database operation failed',
          error: 'Unable to process request at this time'
        });
      }      

    // Default server error
    res.status(err.statusCode || 500).json({
        message: err.message || 'Something went wrong!',
        error: process.env.NODE_ENV === 'production' 
            ? 'Internal server error' 
            : err.message,
        ...(process.env.NODE_ENV !== 'production' && { stack: err.stack })
    });
});


export default app;

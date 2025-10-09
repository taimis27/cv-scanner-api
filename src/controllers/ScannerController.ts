import { Request, Response, NextFunction } from 'express';
import pdf from 'pdf-parse';
import { firestore, FieldValue } from '../config/firebase';

// THIS IS A STUB FILE. The applicant needs to implement the logic.

// Helper function to extract email from CV text
function extractEmail(text: string): string | null {
    const emailRegex = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g;
    const matches = text.match(emailRegex);
    return matches ? matches[0] : null;
}

// Helper function to extract name from CV text with support for common formats
function extractName(text: string): string {
    const suffixMap: Record<string, string> = {
        'jr': 'Jr.',
        'jr.': 'Jr.',
        'sr': 'Sr.',
        'sr.': 'Sr.',
        'ii': 'II',
        'iii': 'III',
        'iv': 'IV',
        'v': 'V'
    };

    const stripTitles = (s: string): string => {
        return s.replace(/\b(mr|mr\.|mrs|mrs\.|ms|ms\.|dr|dr\.)\b/gi, '').trim();
    };

    const normalizeSuffix = (s?: string): string => {
        if (!s) return '';
        const key = s.replace(/[,]/g, '').toLowerCase();
        return suffixMap[key] || s;
    };

    const lines = text
        .split('\n')
        .map(l => l.trim())
        .filter(l => l.length > 0);

    if (lines.length === 0) return '';

    // Prefer first non-empty line that looks name-like (2-4 tokens, may contain comma)
    const candidateLine = lines.find(l => {
        const tokens = l.split(/\s+/).filter(Boolean);
        return tokens.length >= 2 && tokens.length <= 6 && /[A-Za-z]/.test(l);
    }) || lines[0];

    const line = stripTitles(candidateLine).replace(/\s{2,}/g, ' ').trim();

    // Pattern A: Last, First M.I Suffix
    const lastFirstRegex = /^([A-Za-z][A-Za-z\-']+),\s*([A-Za-z][A-Za-z\-']+)(?:\s+([A-Za-z])\.?)*\s*(?:(Jr\.?|Sr\.?|II|III|IV|V))?\s*$/i;
    const mA = line.match(lastFirstRegex);
    if (mA) {
        const last = mA[1];
        const first = mA[2];
        const suffix = normalizeSuffix(mA[4]);
        return suffix ? `${first} ${last} ${suffix}` : `${first} ${last}`;
    }

    // Pattern B: First M.I Last Suffix
    const firstLastRegex = /^([A-Za-z][A-Za-z\-']+)(?:\s+([A-Za-z])\.?)*\s+([A-Za-z][A-Za-z\-']+)(?:\s*(Jr\.?|Sr\.?|II|III|IV|V))?\s*$/i;
    const mB = line.match(firstLastRegex);
    if (mB) {
        const first = mB[1];
        const last = mB[3];
        const suffix = normalizeSuffix(mB[4]);
        return suffix ? `${first} ${last} ${suffix}` : `${first} ${last}`;
    }

    // Fallback: take first two name-like tokens from the line, ignoring emails and common words
    const tokens = line.split(/\s+/);
    const filtered = tokens.filter(word => {
        const lowerWord = word.toLowerCase();
        return !lowerWord.includes('@') &&
               !['cv', 'resume', 'curriculum', 'vitae'].includes(lowerWord);
    }).map(w => w.replace(/^[,]+|[,]+$/g, ''));

    return filtered.slice(0, 2).join(' ');
}

export const scanCv = async (req: Request, res: Response, next: NextFunction) => {
    try {
        console.log('Scan CV request received');
        console.log('Request file:', req.file ? 'Present' : 'Missing');
        console.log('Request body keys:', Object.keys(req.body));
        
        if (!req.file) {
            console.log('No file uploaded');
            return res.status(400).json({ message: 'No CV file uploaded.' });
        }

        console.log('File details:', {
            originalname: req.file.originalname,
            mimetype: req.file.mimetype,
            size: req.file.size
        });

        // TODO: Implement the full scanning logic as per the README.
        // 1. Extract text from the PDF buffer (req.file.buffer).
        console.log('Extracting text from PDF...');
        const data = await pdf(req.file.buffer);
        const cvText = data.text;
        console.log('PDF text extracted, length:', cvText.length);
        
        // 2. Find email and name from the text.
        console.log('Extracting email and name...');
        const email = extractEmail(cvText);
        if (!email) {
            console.log('No email found in CV text');
            return res.status(400).json({ message: 'No email address found in the CV.' });
        }
        console.log('Email found:', email);

        const extractedName = extractName(cvText);
        console.log('Name extracted:', extractedName);
        
        // 3. Fetch active keywords from Firestore.
        console.log('Fetching active keywords from Firestore...');
        let keywordsSnapshot;
        try {
            keywordsSnapshot = await firestore.collection('keywords')
                .where('isActive', '==', true)
                .get();
        } catch (firebaseError: any) {
            // Gracefully handle Firestore NOT_FOUND (code 5) by seeding defaults
            const code = firebaseError?.code || firebaseError?.details || '';
            console.error('Firebase error:', firebaseError);
            if (code === 5 || code === '5' || String(firebaseError).includes('NOT_FOUND')) {
                console.log('Firestore NOT_FOUND encountered. Seeding default keywords...');
                const seedKeywords = ['JavaScript', 'React', 'Node.js', 'Python', 'TypeScript', 'HTML', 'CSS', 'Git', 'MongoDB', 'Express'];
                for (const keyword of seedKeywords) {
                    await firestore.collection('keywords').add({
                        name: keyword,
                        isActive: true,
                        createdAt: FieldValue.serverTimestamp(),
                        updatedAt: FieldValue.serverTimestamp()
                    });
                }
                try {
                    keywordsSnapshot = await firestore.collection('keywords')
                        .where('isActive', '==', true)
                        .get();
                } catch (seedReadError) {
                    console.error('Read after seeding failed:', seedReadError);
                    return res.status(500).json({ message: 'Firestore became available but read failed after seeding.' });
                }
            } else {
                return res.status(500).json({ message: 'Failed to fetch keywords from database.' });
            }
        }
        
        let activeKeywords: string[] = [];
        
        if (keywordsSnapshot.empty) {
            console.log('No keywords found, creating test keywords...');
            const testKeywords = ['JavaScript', 'React', 'Node.js', 'Python', 'TypeScript', 'HTML', 'CSS', 'Git', 'MongoDB', 'Express'];
            
            for (const keyword of testKeywords) {
                await firestore.collection('keywords').add({
                    name: keyword,
                    isActive: true,
                    createdAt: FieldValue.serverTimestamp(),
                    updatedAt: FieldValue.serverTimestamp()
                });
            }
            
            activeKeywords = testKeywords;
            console.log('Test keywords created:', activeKeywords.length);
        } else {
            activeKeywords = keywordsSnapshot.docs.map(doc => doc.data().name);
            console.log('Active keywords found:', activeKeywords.length);
        }
        
        // 4. Match keywords against the cvText.
        const matchedKeywords = activeKeywords.filter(keyword => 
            cvText.toLowerCase().includes(keyword.toLowerCase())
        );
        
        // 5. Save the results to Firestore, using the email as the document ID.
        console.log('Saving results to Firestore...');
        const scannedCvData = {
            email,
            extractedName,
            matchedKeywords,
            fullText: cvText,
            scannedAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp()
        };

        const scannedCvsRef = firestore.collection('scanned_cvs');
        try {
            await scannedCvsRef.doc(email).set(scannedCvData);
            console.log('Results saved to Firestore successfully');
        } catch (saveError: any) {
            const code = saveError?.code || saveError?.details || '';
            console.error('Error saving to Firestore:', saveError);
            if (code === 5 || code === '5' || String(saveError).includes('NOT_FOUND')) {
                return res.status(503).json({ message: 'Firestore database not found for configured project. Check FIREBASE_PROJECT_ID and service account.' });
            }
            return res.status(500).json({ message: 'Failed to save scan results to database.' });
        }
        
        // 6. Return the result.
        try {
            const savedDoc = await scannedCvsRef.doc(email).get();
            const result = {
                id: savedDoc.id,
                ...savedDoc.data(),
                scannedAt: savedDoc.data()?.scannedAt?.toDate?.()?.toISOString(),
                updatedAt: savedDoc.data()?.updatedAt?.toDate?.()?.toISOString()
            };

            console.log('Scan completed successfully');
            res.status(200).json(result);
        } catch (fetchError) {
            console.error('Error fetching saved document:', fetchError);
            return res.status(500).json({ message: 'Failed to retrieve saved scan results.' });
        }
    } catch (error) {
        console.error('Unexpected error in scanCv:', error);
        if (error instanceof Error) {
            return res.status(500).json({ 
                message: 'An unexpected error occurred during CV scanning.', 
                error: error.message 
            });
        }
        return res.status(500).json({ 
            message: 'An unexpected error occurred during CV scanning.' 
        });
    }
};

export const rescanCv = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { email } = req.body;
        if (!email) {
            return res.status(400).json({ message: 'Email is required for rescan.' });
        }

        // TODO: Implement the rescan logic as per the README.
        // 1. Find the CV document in Firestore by email.
        const scannedCvsRef = firestore.collection('scanned_cvs');
        const existingDoc = await scannedCvsRef.doc(email).get();
        
        if (!existingDoc.exists) {
            return res.status(404).json({ message: 'CV not found for the provided email.' });
        }
        
        const existingData = existingDoc.data();
        if (!existingData?.fullText) {
            return res.status(400).json({ message: 'No stored text found for rescanning.' });
        }
        
        // 2. Fetch active keywords from Firestore.
        const keywordsSnapshot = await firestore.collection('keywords')
            .where('isActive', '==', true)
            .get();
        
        const activeKeywords = keywordsSnapshot.docs.map(doc => doc.data().name);
        
        // 3. Re-run matching logic on the stored `fullText`.
        const matchedKeywords = activeKeywords.filter(keyword => 
            existingData.fullText.toLowerCase().includes(keyword.toLowerCase())
        );
        
        // 4. Update the document in Firestore.
        const updatedData = {
            ...existingData,
            matchedKeywords,
            updatedAt: FieldValue.serverTimestamp()
        };
        
        await scannedCvsRef.doc(email).update({
            matchedKeywords,
            updatedAt: FieldValue.serverTimestamp()
        });
        
        // 5. Return the updated document.
        const updatedDoc = await scannedCvsRef.doc(email).get();
        const result = {
            id: updatedDoc.id,
            ...updatedDoc.data(),
            scannedAt: updatedDoc.data()?.scannedAt?.toDate?.()?.toISOString(),
            updatedAt: updatedDoc.data()?.updatedAt?.toDate?.()?.toISOString()
        };
        
        res.status(200).json(result);
    } catch (error) {
        next(error);
    }
};

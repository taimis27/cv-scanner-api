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

    // Filter out words with periods (M.I.) and other unwanted characters
    const filterWords = (words: string[]): string[] => {
        return words.filter(word => {
            const cleanWord = word.replace(/^[,]+|[,]+$/g, '').trim();
            const lowerWord = cleanWord.toLowerCase();
            
            // Skip words with periods (M.I.), emails, and common CV words
            return !cleanWord.includes('.') && 
                   !lowerWord.includes('@') &&
                   !['cv', 'resume', 'curriculum', 'vitae'].includes(lowerWord) &&
                   cleanWord.length > 0;
        });
    };

    const lines = text
        .split('\n')
        .map(l => l.trim())
        .filter(l => l.length > 0);

    if (lines.length === 0) return '';

    // Prioritize the very first line for name extraction
    const firstLine = stripTitles(lines[0]).replace(/\s{2,}/g, ' ').trim();

    // Pattern A: Lastname, Firstname format (including compound surnames)
    // This handles: "Lastname, Firstname", "Lastname Lastname, Firstname", etc.
    const lastFirstRegex = /^([^,]+),\s*([^,]+)$/;
    const lastFirstMatch = firstLine.match(lastFirstRegex);
    
    if (lastFirstMatch) {
        const lastNamesStr = lastFirstMatch[1].trim();
        const firstNamesStr = lastFirstMatch[2].trim();
        
        // Split and filter both parts
        const lastNames = filterWords(lastNamesStr.split(/\s+/));
        const firstNames = filterWords(firstNamesStr.split(/\s+/));
        
        // Look for suffix in the first names part
        const potentialSuffix = firstNames[firstNames.length - 1];
        const suffix = normalizeSuffix(potentialSuffix);
        
        // Remove suffix from first names if it was found
        const cleanFirstNames = suffix ? firstNames.slice(0, -1) : firstNames;
        
        if (lastNames.length > 0 && cleanFirstNames.length > 0) {
            const result = `${cleanFirstNames.join(' ')} ${lastNames.join(' ')}${suffix ? ` ${suffix}` : ''}`;
            return result;
        }
    }

    // Pattern B: Firstname Lastname format (including compound names)
    // This handles: "Firstname Lastname", "Firstname Middlename Lastname", etc.
    const allWords = filterWords(firstLine.split(/\s+/));
    
    if (allWords.length >= 2) {
        // Check if the last word might be a suffix
        const lastWord = allWords[allWords.length - 1];
        const suffix = normalizeSuffix(lastWord);
        
        // If last word is a suffix, remove it and take all remaining words
        const nameWords = suffix ? allWords.slice(0, -1) : allWords;
        
        if (nameWords.length >= 2) {
            const result = `${nameWords.join(' ')}${suffix ? ` ${suffix}` : ''}`;
            return result;
        }
    }

    // Fallback: return the first filtered words if nothing else worked
    return allWords.slice(0, 2).join(' ');
}

export const scanCv = async (req: Request, res: Response, next: NextFunction) => {
    try {
        
        if (!req.file) {
            return res.status(400).json({ message: 'No CV file uploaded.' });
        }


        // TODO: Implement the full scanning logic as per the README.
        // 1. Extract text from the PDF buffer (req.file.buffer).
        const data = await pdf(req.file.buffer);
        const cvText = data.text;
        
        // 2. Find email and name from the text.
        const email = extractEmail(cvText);
        if (!email) {
            return res.status(400).json({ message: 'No email address found in the CV.' });
        }

        const extractedName = extractName(cvText);
        
        // 3. Fetch active keywords from Firestore.
        let keywordsSnapshot;
        try {
            keywordsSnapshot = await firestore.collection('keywords')
                .where('isActive', '==', true)
                .get();
        } catch (firebaseError: any) {
            // Gracefully handle Firestore NOT_FOUND (code 5) by seeding defaults
            const code = firebaseError?.code || firebaseError?.details || '';
            if (code === 5 || code === '5' || String(firebaseError).includes('NOT_FOUND')) {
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
                    return res.status(500).json({ message: 'Firestore became available but read failed after seeding.' });
                }
            } else {
                return res.status(500).json({ message: 'Failed to fetch keywords from database.' });
            }
        }
        
        let activeKeywords: string[] = [];
        
        if (keywordsSnapshot.empty) {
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
        } else {
            activeKeywords = keywordsSnapshot.docs.map(doc => doc.data().name);
        }
        
        // 4. Match keywords against the cvText.
        const matchedKeywords = activeKeywords.filter(keyword => 
            cvText.toLowerCase().includes(keyword.toLowerCase())
        );
        
        // 5. Save the results to Firestore, using the email as the document ID.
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
        } catch (saveError: any) {
            const code = saveError?.code || saveError?.details || '';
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

            res.status(200).json(result);
        } catch (fetchError) {
            return res.status(500).json({ message: 'Failed to retrieve saved scan results.' });
        }
    } catch (error) {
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

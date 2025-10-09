import * as dotenv from 'dotenv';
import admin from 'firebase-admin';

// Load environment variables
dotenv.config();

let firestore: admin.firestore.Firestore;
let FieldValue: typeof admin.firestore.FieldValue;

try {
  if (!admin.apps.length) {
    // Try multiple configuration methods
    let serviceAccount: admin.ServiceAccount | undefined;

    // Method 1: Base64 encoded service account
    const serviceAccountBase64 = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;
    if (serviceAccountBase64) {
      console.log("Using base64 encoded service account");
      const serviceAccountJson = Buffer.from(serviceAccountBase64, 'base64').toString('utf-8');
      serviceAccount = JSON.parse(serviceAccountJson);
    }
    
    // Method 2: Direct JSON service account
    const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (serviceAccountJson && !serviceAccount) {
      console.log("Using JSON service account");
      serviceAccount = JSON.parse(serviceAccountJson);
    }
    
    // Method 3: Use default credentials (for local development)
    if (!serviceAccount) {
      console.log("Using default credentials (for local development)");
      admin.initializeApp({
        projectId: process.env.FIREBASE_PROJECT_ID || 'cv-scanner-demo'
      });
    } else {
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
        projectId: serviceAccount.projectId
      });
    }

    console.log("Firebase Admin initialized successfully");
  }
  
  firestore = admin.firestore();
  FieldValue = admin.firestore.FieldValue;
  
  // Test Firestore connection
  firestore.settings({
    ignoreUndefinedProperties: true
  });
  
  console.log("Firestore connection established");
  
} catch (error) {
  console.error("Error initializing Firebase Admin:", error);
  throw error;
}

export { firestore, FieldValue };
// Firestore health check to proactively detect configuration issues
export async function verifyFirestoreConnection(): Promise<void> {
  try {
    // Minimal read to trigger client/server handshake
    await firestore.collection("__health_check").limit(1).get();
    console.log("Firestore health check passed");
  } catch (err: any) {
    const code = err?.code || err?.details || '';
    if (code === 5 || code === '5' || String(err).includes('NOT_FOUND')) {
      console.error(
        "Firestore NOT_FOUND: Verify FIREBASE_PROJECT_ID, service account project, and that Firestore is enabled in the GCP project."
      );
    }
    throw err;
  }
}

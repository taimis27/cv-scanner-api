import app from './app';
import dotenv from 'dotenv';
import { verifyFirestoreConnection } from './config/firebase';

dotenv.config();

const PORT = process.env.PORT || 8080;

// Verify Firestore connectivity before accepting requests
verifyFirestoreConnection()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server is running at http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Startup aborted. Firestore connectivity failed:', err);
    process.exit(1);
  });

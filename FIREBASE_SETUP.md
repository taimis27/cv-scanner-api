# Firebase Setup Guide

## Quick Setup Options

### Option 1: Create .env file (Recommended)

Create a `.env` file in your project root with one of these configurations:

#### For Local Development (Demo Mode):

```env
FIREBASE_PROJECT_ID=cv-scanner-demo
PORT=8080
```

#### For Real Firebase Project:

```env
FIREBASE_PROJECT_ID=your-actual-project-id
FIREBASE_SERVICE_ACCOUNT_BASE64=your_base64_encoded_service_account_json
PORT=8080
```

### Option 2: Set Environment Variables

You can also set these as system environment variables instead of using a .env file.

## How to Get Firebase Credentials

1. **Go to [Firebase Console](https://console.firebase.google.com/)**
2. **Create a new project** (or use existing)
3. **Enable Firestore Database**:
   - Go to Firestore Database
   - Click "Create database"
   - Choose "Start in test mode"
4. **Get Service Account**:
   - Go to Project Settings > Service Accounts
   - Click "Generate new private key"
   - Download the JSON file
5. **Encode the JSON**:
   - Take the downloaded JSON file
   - Encode it as base64 (use online tools or command line)
   - Put the base64 string in your .env file

## Test the Connection

1. **Start the server**: `npm run dev`
2. **Open browser**: `http://localhost:8080`
3. **Upload a CV**: The system will automatically create test keywords if none exist

## Current Status

✅ **Server is running on port 8080**
✅ **Firebase configuration is flexible** - works with or without credentials
✅ **Auto-creates test keywords** if none exist in Firestore
✅ **Ready to test CV uploads**

## Troubleshooting

If you still get errors:

1. Check the server console for detailed error messages
2. Make sure you have a `.env` file with at least `FIREBASE_PROJECT_ID`
3. Try uploading a CV - the system will show you exactly what's happening

The updated Firebase configuration now supports multiple setup methods and will work even without full credentials for testing!


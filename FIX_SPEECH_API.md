# Fix: Speech-to-Text API Blocked Error

## Error Message
```
Requests to this API speech.googleapis.com method google.cloud.speech.v1.Speech.Recognize are blocked.
```

## Solution: Enable the Speech-to-Text API

### Step 1: Go to Google Cloud Console
1. Open: https://console.cloud.google.com/
2. Make sure you're in the **same project** where your API key was created

### Step 2: Enable Speech-to-Text API
1. Go to: https://console.cloud.google.com/apis/library
2. In the search bar, type: **"Cloud Speech-to-Text API"**
3. Click on **"Cloud Speech-to-Text API"** from the results
4. Click the **"Enable"** button
5. Wait for it to enable (takes a few seconds)

### Step 3: Check API Key Restrictions
1. Go to: https://console.cloud.google.com/apis/credentials
2. Find your API key (the one you're using)
3. Click on it to edit
4. Under **"API restrictions"**:
   - If it says **"Don't restrict key"** → That's fine, no changes needed
   - If it says **"Restrict key"** → Make sure **"Cloud Speech-to-Text API"** is in the allowed list
5. Click **"Save"**

### Step 4: Test Again
1. Restart your Expo app: `npm start -- --clear`
2. Try using Voice Chat again

## Still Not Working?

### Check Billing
- Even though it's free tier, Google Cloud requires a billing account to be set up
- Go to: https://console.cloud.google.com/billing
- Make sure you have a billing account (you won't be charged for free tier)

### Verify API Key
- Make sure you're using the correct API key in your `.env` file
- The key should start with `AIzaSy...`
- No extra spaces or quotes around it

### Check Project
- Make sure the API key and the enabled API are in the **same Google Cloud project**

## Quick Checklist
- ✅ Speech-to-Text API is enabled
- ✅ API key is in the same project
- ✅ API key has access to Speech-to-Text API (not restricted)
- ✅ Billing account is set up (required even for free tier)
- ✅ API key in `.env` file is correct

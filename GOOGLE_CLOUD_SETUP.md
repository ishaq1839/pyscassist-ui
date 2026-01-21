# Google Cloud Speech-to-Text API Setup Guide

## Step-by-Step Instructions

### 1. Create a Google Cloud Account (if you don't have one)
- Go to: https://cloud.google.com/
- Sign up for a free account (you get $300 free credits)

### 2. Create a New Project
1. Go to: https://console.cloud.google.com/
2. Click on the project dropdown at the top
3. Click "New Project"
4. Enter a project name (e.g., "PyscAssistant Voice Chat")
5. Click "Create"

### 3. Enable Speech-to-Text API
1. Go to: https://console.cloud.google.com/apis/library
2. Search for "Cloud Speech-to-Text API"
3. Click on it
4. Click "Enable"

### 4. Create an API Key
1. Go to: https://console.cloud.google.com/apis/credentials
2. Click "Create Credentials" → "API Key"
3. Copy the API key that appears
4. (Optional but recommended) Click "Restrict Key" to:
   - Under "API restrictions", select "Restrict key"
   - Choose "Cloud Speech-to-Text API"
   - Click "Save"

### 5. Add the API Key to Your .env File
Open your `.env` file and add:
```env
EXPO_PUBLIC_GOOGLE_CLOUD_API_KEY=your-copied-api-key-here
```

### 6. Free Tier Information
- **Free tier**: 0-60 minutes of audio transcription per month
- After that: $0.006 per 15 seconds
- No credit card required for free tier

### 7. Restart Your Expo App
After adding the API key, restart Expo:
```bash
npm start -- --clear
```

## Troubleshooting

### API Key Not Working?
- Make sure you've enabled the Speech-to-Text API
- Check that the API key is correctly copied (no extra spaces)
- Verify the API key is not restricted to specific IPs (if you restricted it)

### Getting "Permission Denied" Errors?
- Make sure the Speech-to-Text API is enabled in your project
- Check that your API key has the correct permissions

### Need Help?
- Google Cloud Documentation: https://cloud.google.com/speech-to-text/docs
- API Pricing: https://cloud.google.com/speech-to-text/pricing

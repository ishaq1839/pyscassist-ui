# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **app-example** directory and create a blank **app** directory where you can start developing.

## Environment Configuration

This app requires environment variables for API configuration. Create a `.env` file in the root directory:

1. Copy the example file:
   ```bash
   cp .env.example .env
   ```

2. Update the `.env` file with your actual values:

   - **EXPO_PUBLIC_API_URL**: Your backend API base URL
     - For mobile/Expo apps, use your computer's IP address instead of localhost
     - Example: `http://192.168.1.100:3001`
   
   - **EXPO_PUBLIC_GOOGLE_CLOUD_API_KEY**: Google Cloud Speech-to-Text API key (required for Voice Chat)
     - **Quick setup**: See [GOOGLE_CLOUD_SETUP.md](./GOOGLE_CLOUD_SETUP.md) for detailed step-by-step instructions
     - Get your API key from: https://console.cloud.google.com/apis/credentials
     - Enable the Speech-to-Text API in your Google Cloud project
     - Free tier: 0-60 minutes per month

3. Restart Expo after updating environment variables:
   ```bash
   npm start -- --clear
   ```

**Note**: The `.env` file is gitignored and will not be committed to the repository.

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
# pyscassist-ui

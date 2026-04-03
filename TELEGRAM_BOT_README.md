# LocalFin Telegram Bot Setup

## How It Works

1. **User sends message** → Telegram Bot receives it
2. **Bot calls LocalFin API** → Uses your configured API keys (OpenAI, Anthropic, Google, OpenRouter)
3. **AI responds** → Bot sends response back to user
4. **Voice calls** → Bot converts AI response to speech and sends voice message

## Quick Start

1. **Install dependencies:**
```bash
npm install node-telegram-bot-api openai axios dotenv
```

2. **Create your Telegram bot:**
   - Open Telegram and search for **@BotFather**
   - Send `/newbot` and follow instructions
   - Choose a name (e.g., "LocalFin AI")
   - Choose a username (e.g., "localfin_bot")
   - Copy the bot token (looks like: `123456789:ABCdefGHIjklMNOpqrsTUVwxyz`)

3. **Configure environment:**
   - Copy `.env.telegram` to `.env`
   - Add your `TELEGRAM_BOT_TOKEN`
   - Add API keys for providers you want to use (OpenAI, Anthropic, Google, OpenRouter)

4. **Start LocalFin web app:**
```bash
npm run dev
```

5. **Run the bot (in new terminal):**
```bash
node telegram-bot.js
```

6. **Test it:**
   - Open Telegram
   - Search for your bot username
   - Send `/start`
   - Start chatting!

## Bot Commands

- `/start` - Welcome message and instructions
- `/chat` - Start chatting with AI
- `/call` - Get voice response (converts last AI message to speech)
- `/model` - Change AI model
- `/clear` - Clear conversation history

## Features

✅ **Multi-Provider Support**: Works with OpenAI, Anthropic, Google, OpenRouter
✅ **Conversation Memory**: Remembers last 10 messages per user
✅ **Voice Messages**: Type `/call` to get AI voice responses
✅ **Fast Responses**: Uses LocalFin's optimized API
✅ **Session Management**: Each user has their own conversation

## How Voice Calls Work

1. User types `/call`
2. Bot takes the last AI response
3. Converts it to speech using OpenAI TTS (text-to-speech)
4. Sends voice message back to user

**Note:** This sends voice messages in Telegram. For real phone calls to your phone number, you need Twilio integration (optional).

## Architecture

```
User (Telegram) 
    ↓
Telegram Bot (telegram-bot.js)
    ↓
LocalFin API (localhost:3000/api/chat)
    ↓
AI Provider (OpenAI/Anthropic/Google/OpenRouter)
    ↓
Response back to user
```

## Troubleshooting

**Bot not responding?**
- Check if `npm run dev` is running (LocalFin API must be running)
- Check if `node telegram-bot.js` is running
- Verify bot token in `.env`

**Voice calls not working?**
- Requires OpenAI API key
- Check OPENAI_API_KEY in `.env`

**API errors?**
- Make sure at least one API key is configured
- Check API key is valid

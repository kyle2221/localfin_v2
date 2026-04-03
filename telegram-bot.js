require('dotenv').config();
const TelegramBot = require('node-telegram-bot-api');
const axios = require('axios');

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const LOCALFIN_API = process.env.LOCALFIN_API || 'http://localhost:3000';

const API_KEYS = {
  openai: process.env.OPENAI_API_KEY,
  anthropic: process.env.ANTHROPIC_API_KEY,
  google: process.env.GOOGLE_API_KEY,
  openrouter: process.env.OPENROUTER_API_KEY,
};

const bot = new TelegramBot(BOT_TOKEN, { polling: true });

// User sessions: { history: [], model: string }
const sessions = new Map();

// Models grouped by provider with free tier info
const MODELS = [
  // Free / no-cost models first
  { id: 'meta-llama/llama-3.1-8b-instruct:free', label: 'Llama 3.1 8B (FREE)', provider: 'openrouter', free: true, regions: ['all'] },
  { id: 'meta-llama/llama-3.2-3b-instruct:free', label: 'Llama 3.2 3B (FREE)', provider: 'openrouter', free: true, regions: ['all'] },
  { id: 'google/gemma-2-9b-it:free', label: 'Gemma 2 9B (FREE)', provider: 'openrouter', free: true, regions: ['all'] },
  { id: 'mistralai/mistral-7b-instruct:free', label: 'Mistral 7B (FREE)', provider: 'openrouter', free: true, regions: ['all'] },
  { id: 'deepseek/deepseek-r1:free', label: 'DeepSeek R1 (FREE)', provider: 'openrouter', free: true, regions: ['all'] },
  // Paid models
  { id: 'gemini-2.0-flash-exp', label: 'Gemini 2.0 Flash', provider: 'google', free: false, regions: ['all'] },
  { id: 'gemini-1.5-pro', label: 'Gemini 1.5 Pro', provider: 'google', free: false, regions: ['all'] },
  { id: 'gpt-4o-mini', label: 'GPT-4o Mini', provider: 'openai', free: false, regions: ['all'] },
  { id: 'gpt-4o', label: 'GPT-4o', provider: 'openai', free: false, regions: ['all'] },
  { id: 'claude-haiku-4-5-20251001', label: 'Claude Haiku', provider: 'anthropic', free: false, regions: ['all'] },
  { id: 'claude-sonnet-4-6', label: 'Claude Sonnet', provider: 'anthropic', free: false, regions: ['all'] },
  { id: 'deepseek/deepseek-chat', label: 'DeepSeek Chat', provider: 'openrouter', free: false, regions: ['all'] },
];

// Auto-pick best free model based on available keys and region hint
function getAutoModel(languageCode) {
  const lang = (languageCode || '').toLowerCase();

  // Check which keys are configured (non-placeholder)
  const hasOpenRouter = API_KEYS.openrouter && !API_KEYS.openrouter.includes('your_');
  const hasGoogle = API_KEYS.google && !API_KEYS.google.includes('your_');
  const hasOpenAI = API_KEYS.openai && !API_KEYS.openai.includes('your_');
  const hasAnthropic = API_KEYS.anthropic && !API_KEYS.anthropic.includes('your_');

  // Prefer free OpenRouter models for all regions
  if (hasOpenRouter) {
    // DeepSeek preferred for Chinese-language users
    if (lang === 'zh') return 'deepseek/deepseek-r1:free';
    return 'meta-llama/llama-3.1-8b-instruct:free';
  }

  // Fall back to paid models if no OpenRouter
  if (hasGoogle) return 'gemini-2.0-flash-exp';
  if (hasOpenAI) return 'gpt-4o-mini';
  if (hasAnthropic) return 'claude-haiku-4-5-20251001';

  return 'gpt-4o-mini';
}

function getSession(chatId) {
  if (!sessions.has(chatId)) {
    sessions.set(chatId, { history: [], model: null });
  }
  return sessions.get(chatId);
}

function getModelForUser(chatId, languageCode) {
  const session = getSession(chatId);
  if (!session.model) {
    session.model = getAutoModel(languageCode);
  }
  return session.model;
}

// Available models filtered by configured keys
function getAvailableModels() {
  const hasOpenRouter = API_KEYS.openrouter && !API_KEYS.openrouter.includes('your_');
  const hasGoogle = API_KEYS.google && !API_KEYS.google.includes('your_');
  const hasOpenAI = API_KEYS.openai && !API_KEYS.openai.includes('your_');
  const hasAnthropic = API_KEYS.anthropic && !API_KEYS.anthropic.includes('your_');

  return MODELS.filter(m => {
    if (m.provider === 'openrouter') return hasOpenRouter;
    if (m.provider === 'google') return hasGoogle;
    if (m.provider === 'openai') return hasOpenAI;
    if (m.provider === 'anthropic') return hasAnthropic;
    return false;
  });
}

bot.on('message', async (msg) => {
  const chatId = msg.chat.id;
  const text = msg.text;
  if (!text) return;

  if (text === '/start') {
    const session = getSession(chatId);
    session.history = [];
    const autoModel = getAutoModel(msg.from.language_code);
    session.model = autoModel;
    const modelInfo = MODELS.find(m => m.id === autoModel);
    bot.sendMessage(chatId,
      `🚀 *LocalFin AI Assistant*\n\n*Available Commands:*\n/switchmodel — Change AI model\n/model — Show current model\n/clear — Clear conversation\n/call — Voice response\n\n*Auto-selected model:* ${modelInfo?.label || autoModel}\n\nSend any message to start chatting!`,
      { parse_mode: 'Markdown' }
    );
    return;
  }

  if (text === '/clear') {
    const session = getSession(chatId);
    session.history = [];
    bot.sendMessage(chatId, '✅ Conversation cleared');
    return;
  }

  if (text === '/model') {
    const model = getModelForUser(chatId, msg.from.language_code);
    const modelInfo = MODELS.find(m => m.id === model);
    bot.sendMessage(chatId, `🤖 Current model: *${modelInfo?.label || model}*\n\nUse /switchmodel to change it.`, { parse_mode: 'Markdown' });
    return;
  }

  if (text === '/switchmodel') {
    const available = getAvailableModels();
    if (available.length === 0) {
      bot.sendMessage(chatId, '❌ No API keys configured. Add keys to .env to use models.');
      return;
    }

    const currentModel = getModelForUser(chatId, msg.from.language_code);

    // Build inline keyboard (2 columns)
    const buttons = available.map(m => ({
      text: (m.id === currentModel ? '✅ ' : '') + m.label,
      callback_data: `model:${m.id}`
    }));

    // Add auto-detect button
    buttons.unshift({ text: '🤖 Auto-detect (recommended)', callback_data: 'model:auto' });

    // Pair into rows of 1
    const inline_keyboard = buttons.map(b => [b]);

    bot.sendMessage(chatId, '🔄 *Select a model:*', {
      parse_mode: 'Markdown',
      reply_markup: { inline_keyboard }
    });
    return;
  }

  if (text === '/call') {
    const session = getSession(chatId);
    bot.sendMessage(chatId, '📞 Generating voice response...');
    await makeVoiceCall(chatId, session.history);
    return;
  }

  bot.sendChatAction(chatId, 'typing');

  try {
    const session = getSession(chatId);
    const model = getModelForUser(chatId, msg.from.language_code);

    session.history.push({ role: 'user', content: text });

    const response = await axios.post(`${LOCALFIN_API}/api/chat`, {
      messages: session.history,
      model,
      systemPrompt: 'You are LocalFin AI, a trading and finance assistant. Be concise.',
      apiKeys: API_KEYS,
      stream: false
    });

    const reply = response.data.content;
    session.history.push({ role: 'assistant', content: reply });
    sessions.set(chatId, { ...session, history: session.history.slice(-10) });

    const modelInfo = MODELS.find(m => m.id === model);
    bot.sendMessage(chatId, reply + `\n\n_— ${modelInfo?.label || model}_`, { parse_mode: 'Markdown' });
  } catch (error) {
    bot.sendMessage(chatId, '❌ Error: ' + (error.response?.data?.error || error.message));
  }
});

// Handle model selection from inline keyboard
bot.on('callback_query', async (query) => {
  const chatId = query.message.chat.id;
  const data = query.data;

  if (data.startsWith('model:')) {
    const picked = data.replace('model:', '');
    const session = getSession(chatId);

    let selectedId;
    if (picked === 'auto') {
      selectedId = getAutoModel(query.from.language_code);
    } else {
      selectedId = picked;
    }

    session.model = selectedId;
    const modelInfo = MODELS.find(m => m.id === selectedId);
    const label = modelInfo?.label || selectedId;

    bot.answerCallbackQuery(query.id, { text: `Switched to ${label}` });
    bot.editMessageText(
      `✅ Model set to: *${label}*${picked === 'auto' ? ' (auto-selected)' : ''}`,
      { chat_id: chatId, message_id: query.message.message_id, parse_mode: 'Markdown' }
    );
  }
});

async function makeVoiceCall(chatId, history) {
  try {
    const lastMessage = history[history.length - 1]?.content || 'Hello! How can I help you today?';

    const OpenAI = require('openai');
    const openai = new OpenAI({ apiKey: API_KEYS.openai });

    const ttsResponse = await openai.audio.speech.create({
      model: 'tts-1-hd',
      voice: 'nova',
      input: lastMessage,
      speed: 1.1
    });

    const audioBuffer = Buffer.from(await ttsResponse.arrayBuffer());
    await bot.sendVoice(chatId, audioBuffer, { caption: '🎙️ Voice response from LocalFin AI' });
  } catch (error) {
    bot.sendMessage(chatId, '❌ Voice call failed: ' + error.message);
  }
}

console.log('🤖 LocalFin Telegram Bot running...');
console.log('📡 Connected to:', LOCALFIN_API);
console.log('🔑 API Keys configured:', Object.keys(API_KEYS).filter(k => API_KEYS[k] && !API_KEYS[k].includes('your_')).join(', ') || 'none');

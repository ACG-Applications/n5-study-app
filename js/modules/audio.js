// ==================== AUDIO MODULE ====================
// Simple TTS (Text-to-Speech) function for pronunciation

let currentUtterance = null;
let voicesLoaded = false;

// Load voices when available
function loadVoices() {
    if (typeof window.speechSynthesis !== 'undefined') {
        // Try to force voices to load
        window.speechSynthesis.getVoices();
    }
}

// Speak Japanese text
// lang / rate are optional: story-quiz.js and sentenceBuilder.js pass them to
// drive their 0.75x / 1.0x / 1.25x speed controls (previously ignored).
function speakText(text, lang = 'ja-JP', rate = 0.85) {
    if (!text) return;
    
    // Check if speech synthesis is available
    if (typeof window.speechSynthesis === 'undefined') {
        console.warn('Speech synthesis not supported in this browser');
        return;
    }
    
    // Cancel any ongoing speech
    if (window.speechSynthesis.speaking) {
        window.speechSynthesis.cancel();
    }
    
    // Create utterance
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = typeof rate === 'number' && rate > 0 ? rate : 0.85;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;
    
    // The learner's choice wins; the lookup below is only what happens when they
    // have not chosen one, or the one they chose is no longer installed.
    const voices = window.speechSynthesis.getVoices();
    const japaneseVoice =
        (window.voicePicker && window.voicePicker.selected()) ||
        voices.find(voice =>
            voice.lang === 'ja-JP' ||
            voice.lang === 'ja' ||
            voice.name.includes('Japanese') ||
            voice.name.includes('Kyoko') ||
            voice.name.includes('Otoya')
        );
    
    if (japaneseVoice) {
        utterance.voice = japaneseVoice;
    }
    
    // Store current utterance
    currentUtterance = utterance;
    
    // Speak
    window.speechSynthesis.speak(utterance);
}

// Stop current speech
function stopSpeech() {
    if (typeof window.speechSynthesis !== 'undefined') {
        window.speechSynthesis.cancel();
        currentUtterance = null;
    }
}

// Speak a Japanese word/phrase (alias)
function speakJapanese(text) {
    speakText(text);
}

// Event listener for voices to load
if (typeof window.speechSynthesis !== 'undefined') {
    window.speechSynthesis.onvoiceschanged = function() {
        voicesLoaded = true;
        console.log('Voices loaded for TTS');
    };
    
    // Initial load attempt
    setTimeout(loadVoices, 100);
}

// Export for global use
window.speakText = speakText;
window.stopSpeech = stopSpeech;
window.speakJapanese = speakJapanese;

console.log('Audio module loaded');
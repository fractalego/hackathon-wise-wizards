export class SpeechService {
  private voiceId: string = 'JBFqnCBsd6RMkjVDRZzb'; // Default voice ID
  private isEnabled: boolean = true;
  private currentAudio: HTMLAudioElement | null = null;
  private apiKey: string;
  private soundEffects: Map<string, string> = new Map(); // Cache for sound effects

  constructor() {
    // Access environment variable through webpack's DefinePlugin
    this.apiKey = process.env.ELEVENLABS_API_KEY || '';

    if (!this.apiKey) {
      console.warn('⚠️ ElevenLabs API key not found. Speech will be disabled.');
      console.log('💡 Add ELEVENLABS_API_KEY to your .env file to enable speech.');
      this.isEnabled = false;
    } else {
      // Show partial key for debugging (hide most characters)
      const maskedKey = this.apiKey.length > 8
        ? this.apiKey.substring(0, 4) + '***' + this.apiKey.substring(this.apiKey.length - 4)
        : '***';
      console.log('🎙️ ElevenLabs speech service initialized with key:', maskedKey);
      console.log('🔑 Key length:', this.apiKey.length);

      // Generate sound effects on initialization
      this.initializeSoundEffects();
    }
  }

  private async initializeSoundEffects(): Promise<void> {
    try {
      console.log('🎵 Generating game sound effects...');

      // Generate enemy contact sound effect
      await this.generateSoundEffect('enemy_hit', 'Ouch! Ah! Ow!');

      // Generate treasure collection sound effect
      await this.generateSoundEffect('treasure_found', 'Ding! Sparkle! Chime!');

      console.log('✨ Sound effects ready!');
    } catch (error) {
      console.warn('⚠️ Could not generate sound effects:', error);
    }
  }

  async speak(text: string): Promise<void> {
    if (!this.isEnabled || !text.trim() || !this.apiKey) {
      return;
    }

    try {
      console.log('🎙️ Speaking:', text);

      // Stop any currently playing audio
      this.stopSpeaking();

      // Generate audio from text using direct HTTP call
      const audioBlob = await this.generateSpeech(text);

      // Create audio URL and play
      const audioUrl = URL.createObjectURL(audioBlob);
      this.currentAudio = new Audio(audioUrl);

      // Play the audio
      await this.playAudio(this.currentAudio);

      console.log('🔊 Speech completed');
    } catch (error) {
      console.error('❌ Speech generation failed:', error);
      // Gracefully degrade - don't block gameplay if speech fails
    }
  }

  private async generateSpeech(text: string): Promise<Blob> {
    const url = `https://api.elevenlabs.io/v1/text-to-speech/${this.voiceId}`;

    console.log('🌐 Making ElevenLabs API request to:', url);
    console.log('📝 Text to speak:', text.substring(0, 50) + (text.length > 50 ? '...' : ''));

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Accept': 'audio/mpeg',
        'Content-Type': 'application/json',
        'xi-api-key': this.apiKey
      },
      body: JSON.stringify({
        text: text,
        model_id: 'eleven_multilingual_v2',
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.5
        }
      })
    });

    console.log('📡 API Response status:', response.status);

    if (!response.ok) {
      let errorMessage = `ElevenLabs API error: ${response.status}`;

      try {
        const errorBody = await response.text();
        console.error('❌ API Error details:', errorBody);
        errorMessage += ` - ${errorBody}`;
      } catch (e) {
        console.error('❌ Could not read error response body');
      }

      // Provide specific help for common error codes
      if (response.status === 401) {
        console.error('🔑 Authentication failed. Check your ElevenLabs API key.');
        console.error('💡 Make sure ELEVENLABS_API_KEY in .env is correct and valid.');
        console.error('🌐 You can find your API key at: https://elevenlabs.io/app/speech-synthesis');
      } else if (response.status === 429) {
        console.error('⏱️ Rate limit exceeded. Please wait before trying again.');
      } else if (response.status === 400) {
        console.error('📝 Invalid request. Check the text and voice settings.');
      }

      throw new Error(errorMessage);
    }

    return await response.blob();
  }

  private async playAudio(audio: HTMLAudioElement): Promise<void> {
    return new Promise((resolve, reject) => {
      audio.onended = () => resolve();
      audio.onerror = () => reject(new Error('Audio playback failed'));
      audio.play().catch(reject);
    });
  }

  stopSpeaking(): void {
    if (this.currentAudio) {
      try {
        this.currentAudio.pause();
        this.currentAudio.currentTime = 0;
        // Clean up the blob URL to prevent memory leaks
        if (this.currentAudio.src) {
          URL.revokeObjectURL(this.currentAudio.src);
        }
        this.currentAudio = null;
        console.log('🔇 Speech stopped');
      } catch (error) {
        console.warn('Could not stop current speech:', error);
      }
    }
  }

  setVoice(voiceId: string): void {
    this.voiceId = voiceId;
    console.log('🎭 Voice changed to:', voiceId);
  }

  toggleSpeech(): boolean {
    this.isEnabled = !this.isEnabled;
    console.log('🔊 Speech', this.isEnabled ? 'enabled' : 'disabled');

    if (!this.isEnabled) {
      this.stopSpeaking();
    }

    return this.isEnabled;
  }

  isEnabledSpeech(): boolean {
    return this.isEnabled;
  }

  // Clean text for better speech synthesis
  private cleanTextForSpeech(text: string): string {
    return text
      .replace(/[🎉✨🧙‍♂️💰🏆]/g, '') // Remove emojis
      .replace(/\n/g, ' ') // Replace newlines with spaces
      .replace(/\s+/g, ' ') // Collapse multiple spaces
      .trim();
  }

  async speakWizardText(text: string): Promise<void> {
    const cleanedText = this.cleanTextForSpeech(text);
    await this.speak(cleanedText);
  }

  private async generateSoundEffect(effectName: string, soundText: string): Promise<void> {
    if (!this.isEnabled || !this.apiKey) {
      return;
    }

    try {
      console.log(`🔊 Generating ${effectName} sound effect...`);

      // Generate audio with specific settings for sound effects
      const audioBlob = await this.generateSpeechEffect(soundText);
      const audioUrl = URL.createObjectURL(audioBlob);

      // Cache the sound effect
      this.soundEffects.set(effectName, audioUrl);

      console.log(`✅ ${effectName} sound effect generated and cached`);
    } catch (error) {
      console.error(`❌ Failed to generate ${effectName} sound effect:`, error);
    }
  }

  private async generateSpeechEffect(text: string): Promise<Blob> {
    const url = `https://api.elevenlabs.io/v1/text-to-speech/${this.voiceId}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Accept': 'audio/mpeg',
        'Content-Type': 'application/json',
        'xi-api-key': this.apiKey
      },
      body: JSON.stringify({
        text: text,
        model_id: 'eleven_multilingual_v2',
        voice_settings: {
          stability: 0.3,      // Lower stability for more expressive sound effects
          similarity_boost: 0.3, // Lower similarity for more varied sounds
          style: 0.8,          // Higher style for more dramatic effect
          use_speaker_boost: true
        }
      })
    });

    if (!response.ok) {
      throw new Error(`ElevenLabs API error: ${response.status}`);
    }

    return await response.blob();
  }

  async playSoundEffect(effectName: string): Promise<void> {
    if (!this.isEnabled || !this.soundEffects.has(effectName)) {
      return;
    }

    try {
      const audioUrl = this.soundEffects.get(effectName)!;
      const audio = new Audio(audioUrl);

      // Don't stop current speech for sound effects
      audio.volume = 0.7; // Slightly quieter than speech
      await audio.play();

      console.log(`🔊 Played ${effectName} sound effect`);
    } catch (error) {
      console.warn(`Could not play ${effectName} sound effect:`, error);
    }
  }

  // Public methods for game events
  async playEnemyHitSound(): Promise<void> {
    await this.playSoundEffect('enemy_hit');
  }

  async playTreasureFoundSound(): Promise<void> {
    await this.playSoundEffect('treasure_found');
  }

  // Clear sound effects cache
  clearSoundEffects(): void {
    this.soundEffects.forEach(url => {
      URL.revokeObjectURL(url);
    });
    this.soundEffects.clear();
    console.log('🧹 Sound effects cache cleared');
  }
}

export default SpeechService;
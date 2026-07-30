import wave
import struct
import math

# Parameters
duration = 0.2  # seconds
frequency = 880  # Hz (A5 - nice sharp beep)
sample_rate = 44100
amplitude = 16000

# Generate sine wave
samples = []
for i in range(int(duration * sample_rate)):
    t = i / sample_rate
    value = amplitude * math.sin(2 * math.pi * frequency * t)
    # Add a quick fade out
    if t > duration * 0.7:
        value = value * (1 - (t - duration * 0.7) / (duration * 0.3))
    samples.append(int(value))

# Write to WAV file (Expo can play WAV too)
with wave.open('beep.wav', 'w') as wav:
    wav.setnchannels(1)
    wav.setsampwidth(2)
    wav.setframerate(sample_rate)
    wav.writeframes(struct.pack('<' + 'h' * len(samples), *samples))

print("✅ Created beep.wav")

"""
Makes Jargo's voice clips in one go, on a free Google Colab GPU (or any computer with an NVIDIA GPU).

Steps (Colab: Runtime > Change runtime type > T4 GPU):
  1. Upload three things to Colab's file panel:
       - texts.json        made on your computer with `npm run audio:export` (web/data/audio/texts.json)
       - referentie.wav    5-10 seconds of one person speaking clearly, without background noise
       - this file         generate_voice.py
  2. Run in a cell:
       !pip install -q chatterbox-tts pydub "setuptools<81"
       !pip install -q "transformers==5.2.0" "torchvision==0.21.0" "torchaudio==2.6.0"
     (the second line matches Colab's torchvision to the torch 2.6 that chatterbox needs)
       !python generate_voice.py --texts texts.json --reference referentie.wav
     (add --babbeldoos for the Flemish accent adapters, see LICENCE below)
  3. Download the folder `clips` (it is zipped as clips.zip), unzip it on your computer and run:
       npm run audio:import -- path/to/clips --voice <name of this voice>

Engines
  default       Chatterbox Multilingual (Resemble AI, MIT licence) speaking Dutch with the accent of
                your reference voice. Fine for a product you sell.
  --babbeldoos  Howest's Flemish LoRA adapters on top of Chatterbox: a more Flemish accent.
                LICENCE: CC-BY-NC-4.0 = NON-COMMERCIAL ONLY. Do not use these clips in a paid
                product without written permission from Howest AI Lab.

Both add an inaudible Perth watermark (part of Chatterbox). Only use the voice of someone who agreed
to it in writing. The script resumes where it stopped: clips that exist are skipped.

Better results for hard texts (word groups, English loan words):
  --respell respell.json   {"reachtruck": "rietsjtruk"}: say it as written on the right
  --redo                   make the texts in --texts again, even when they already have a clip
  --cfg-weight 0.3         slower, calmer delivery
"""
import argparse
import json
import os
import shutil
import sys

parser = argparse.ArgumentParser()
parser.add_argument("--texts", default="texts.json")
parser.add_argument("--reference", required=True, help="wav of 5-10 seconds of the chosen voice")
parser.add_argument("--out", default="clips")
parser.add_argument("--babbeldoos", action="store_true", help="Flemish adapters (non-commercial licence)")
parser.add_argument("--style", default="Conversational", help="babbeldoos only: Conversational or Narration")
parser.add_argument("--strength", type=float, default=1.0, help="babbeldoos only: 0.0 = plain Chatterbox, 1.0 = full Flemish")
parser.add_argument("--exaggeration", type=float, default=0.4, help="chatterbox only: lower = calmer voice")
parser.add_argument("--cfg-weight", type=float, default=0.5, help="chatterbox only: lower = slower, more careful")
parser.add_argument("--respell", help="json {text or word: how to say it}, for loan words")
parser.add_argument("--redo", action="store_true", help="make these texts again, replacing their clips")
args = parser.parse_args()

import torch
import torchaudio
from pydub import AudioSegment

device = "cuda" if torch.cuda.is_available() else "cpu"
if device == "cpu":
    print("Geen GPU gevonden: dit werkt, maar is erg traag. In Colab: Runtime > Change runtime type > T4 GPU.")

texts = json.load(open(args.texts, encoding="utf-8"))
os.makedirs(args.out, exist_ok=True)
manifest_path = os.path.join(args.out, "manifest.json")
manifest = json.load(open(manifest_path, encoding="utf-8")) if os.path.exists(manifest_path) else []
done = {m["text"] for m in manifest}
respell = {k.lower(): v for k, v in json.load(open(args.respell, encoding="utf-8")).items()} if args.respell else {}
if args.redo:
    redo = {t["text"] for t in texts}
    manifest = [m for m in manifest if m["text"] not in redo]
    done -= redo


def prepare(text: str) -> str:
    """What the model reads: loan words respelled, acronyms spelled out, and always a closing
    full stop, which helps the model end cleanly instead of trailing off."""
    if text.lower() in respell:
        text = respell[text.lower()]
    out = []
    for word in text.split(" "):
        core = word.strip(".,!?;:")
        if core.lower() in respell:
            word = word.replace(core, respell[core.lower()])
        # The models read acronyms as words ("EHBO" -> nonsense). Spell short all-caps words out.
        elif 2 <= len(core) <= 5 and core.isupper() and core.isalpha():
            word = word.replace(core, "-".join(core))
        out.append(word)
    text = " ".join(out).strip()
    if text and text[-1] not in ".!?":
        text += "."
    return text[0].upper() + text[1:] if text else text


def trim(clip):
    """Cuts silence (and quiet trailing noise) from both ends, keeping a short natural pause."""
    from pydub.silence import detect_leading_silence

    threshold = clip.dBFS - 30
    start = detect_leading_silence(clip, silence_threshold=threshold)
    end = detect_leading_silence(clip.reverse(), silence_threshold=threshold)
    start, end = max(0, start - 80), max(0, end - 120)
    return clip[start : len(clip) - end] if len(clip) - end > start else clip


if args.babbeldoos:
    from huggingface_hub import snapshot_download

    repo = snapshot_download("Howest-AI-Lab/babbeldoos-flemish-tts")
    sys.path.insert(0, repo)  # babbeldoos.py lives in the model repo
    from babbeldoos import Babbeldoos

    tts = Babbeldoos.from_pretrained("Howest-AI-Lab/babbeldoos-flemish-tts", device="cpu").to(device)
    sample_rate = tts.sr

    def synth(text):
        return tts.generate(text, reference=args.reference, model=args.style, strength=args.strength)

    voice = f"babbeldoos-{args.style.lower()}"
else:
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS

    tts = ChatterboxMultilingualTTS.from_pretrained(device=device)
    sample_rate = tts.sr

    def synth(text):
        return tts.generate(
            text, language_id="nl", audio_prompt_path=args.reference, exaggeration=args.exaggeration, cfg_weight=args.cfg_weight
        )

    voice = "chatterbox-nl"

print(f"{len(texts)} teksten, {len(done)} al klaar, stem: {voice}")
for n, item in enumerate(texts, 1):
    text = item["text"]
    if text in done:
        continue
    name = f"{len(manifest) + 1:05d}{'r' if args.redo else ''}.mp3"
    wav_path = os.path.join(args.out, "tmp.wav")
    try:
        wav = synth(prepare(text))
        if not torch.is_tensor(wav):
            wav = torch.as_tensor(wav)
        if wav.dim() == 1:
            wav = wav.unsqueeze(0)
        torchaudio.save(wav_path, wav.cpu().float(), sample_rate)
        # Small mono mp3 with the volume evened out.
        clip = trim(AudioSegment.from_wav(wav_path).set_channels(1)).normalize(headroom=1.0)
        clip.export(os.path.join(args.out, name), format="mp3", bitrate="64k")
    except Exception as error:  # one bad text should not stop the whole run
        print(f"  overgeslagen: {text!r}: {error}")
        continue
    manifest.append({"text": text, "file": name, "voice": voice})
    done.add(text)
    if n % 20 == 0 or n == len(texts):
        json.dump(manifest, open(manifest_path, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        print(f"  {n}/{len(texts)}")

json.dump(manifest, open(manifest_path, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
if os.path.exists(os.path.join(args.out, "tmp.wav")):
    os.remove(os.path.join(args.out, "tmp.wav"))
shutil.make_archive(args.out, "zip", args.out)
print(f"Klaar: {len(manifest)} opnames in {args.out}/ en {args.out}.zip. Luister er eerst een paar na!")

export async function trimAudio(file:Blob, start:number, end:number) {
  const context = new AudioContext()
  try {
    const buffer = await context.decodeAudioData(await file.arrayBuffer())
    const first = Math.max(0,Math.round(start * buffer.sampleRate))
    const last = Math.min(buffer.length, Math.round(end * buffer.sampleRate))
    if (first >= last) throw new Error('The trim must finish after it starts.')
    const length = last - first
    const wav = new DataView(new ArrayBuffer(44 + length * 2))
    function text(offset:number,value:string) {
      for (let i=0; i<value.length; i++) wav.setUint8(offset+i,value.charCodeAt(i))
    }
    text(0,'RIFF'); wav.setUint32(4,36+length*2,true); text(8,'WAVE'); text(12,'fmt ')
    wav.setUint32(16,16,true); wav.setUint16(20,1,true); wav.setUint16(22,1,true)
    wav.setUint32(24,buffer.sampleRate,true); wav.setUint32(28,buffer.sampleRate*2,true)
    wav.setUint16(32,2,true); wav.setUint16(34,16,true); text(36,'data'); wav.setUint32(40,length*2,true)
    const channels = Array.from({length:buffer.numberOfChannels},(_,i) => buffer.getChannelData(i))
    let peak = 0
    const samples = new Float32Array(length)
    for (let i=0;i<length;i++) {
      samples[i] = channels.reduce((sum,channel) => sum + channel[first+i],0) / channels.length
      peak = Math.max(peak,Math.abs(samples[i]))
    }
    const gain = peak ? .85 / peak : 1
    for (let i=0;i<length;i++) wav.setInt16(44+i*2,Math.round(samples[i]*gain*32767),true)
    return new File([wav],'phonics.wav',{type:'audio/wav'})
  } finally {
    await context.close()
  }
}

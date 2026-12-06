# Test media

Generated with ffmpeg's test patterns (no third-party content):

```sh
ffmpeg -f lavfi -i testsrc2=size=320x240:rate=30 -f lavfi -i sine=frequency=440:sample_rate=48000 -t 3 \
  -c:v libvpx-vp9 -b:v 300k -pix_fmt yuv420p -c:a libopus -b:a 64k clip.webm
ffmpeg -f lavfi -i testsrc2=size=320x240:rate=30 -f lavfi -i sine=frequency=660:sample_rate=48000 -t 3 \
  -c:v libx264 -profile:v baseline -pix_fmt yuv420p -b:v 300k -c:a aac -b:a 64k -movflags +faststart clip.mp4
ffmpeg -i clip.mp4 -c copy clip.mov
ffmpeg -f lavfi -i testsrc2=size=240x320:rate=30 -t 2 -c:v libvpx-vp9 -b:v 200k -pix_fmt yuv420p tall.webm
```

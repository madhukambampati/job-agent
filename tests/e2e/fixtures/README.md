# Test media

Generated with ffmpeg's test patterns (no third-party content):

```sh
ffmpeg -f lavfi -i testsrc2=size=320x240:rate=30 -f lavfi -i sine=frequency=440:sample_rate=48000 -t 3 \
  -c:v libvpx-vp9 -b:v 300k -pix_fmt yuv420p -c:a libopus -b:a 64k clip.webm
ffmpeg -f lavfi -i testsrc2=size=320x240:rate=30 -f lavfi -i sine=frequency=660:sample_rate=48000 -t 3 \
  -c:v libx264 -profile:v baseline -pix_fmt yuv420p -b:v 300k -c:a aac -b:a 64k -movflags +faststart clip.mp4
ffmpeg -i clip.mp4 -c copy clip.mov
ffmpeg -f lavfi -i testsrc2=size=160x96:rate=24 -f lavfi -i sine=frequency=523:sample_rate=44100 -t 4 \
  -c:v libx264 -g 96 -pix_fmt yuv420p -profile:v baseline -b:v 90k -ac 2 -c:a aac -profile:a aac_low -b:a 96k -movflags +faststart trim-44100.mp4
ffmpeg -f lavfi -i color=c=blue:size=96x64:rate=30 -itsoffset 0.5 -f lavfi -i sine=frequency=530:sample_rate=8000 -t 1.5 \
  -c:v libx264 -profile:v baseline -pix_fmt yuv420p -ac 1 -c:a aac -b:a 24k -movflags +faststart trim-delayed-8k.mp4
ffmpeg -f lavfi -i testsrc2=size=240x320:rate=30 -t 2 -c:v libvpx-vp9 -b:v 200k -pix_fmt yuv420p tall.webm
```

`novel.epub`, `note.rtf`, `note.odt` and `comic.cbz` hold invented content for the File to PDF pages: pandoc made the book
(and a .docx that LibreOffice saved as RTF and ODT); the comic is a ZIP of three generated pictures named p1, p2 and p10.

`report.docx` (python-docx) and `book.xlsx` (openpyxl) hold invented content for the Word and Excel tools: headings, lists,
a banded table that crosses a page, a picture, Telugu and Hindi text and page-number fields; dates, a leading-zero code, text
that looks like a formula, a second sheet and an empty one.

`Publishing.xlsx` and `Hours.xlsx` use invented XlsxWriter data. The first hides row 3, column C and two sheets
(one marked veryHidden). The second has elapsed hours in [h]:mm format and ordinary clock times.

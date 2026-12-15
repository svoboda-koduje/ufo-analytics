"""Generate derivatives only from matched local originals. Upload is opt-in."""
import argparse, hashlib, json, os, subprocess
from pathlib import Path
from PIL import Image, ImageOps
import pymupdf as fitz

root=Path(__file__).resolve().parents[1]/'frontend'
def run(*args):
    subprocess.run(['ffmpeg','-loglevel','error','-y',*map(str,args)],check=True)
def image(im,target):
    im=ImageOps.exif_transpose(im).convert('RGB')
    im.thumbnail((480,2000),Image.Resampling.LANCZOS)
    for quality in (82,74,65,56):
        im.save(target,quality=quality,method=6)
        if target.stat().st_size<=28000:
            break

def generate(path,kind,dst,hover):
    meta={'file_size_bytes':path.stat().st_size}
    if kind=='PDF':
        with fitz.open(path) as doc:
            pix=doc[0].get_pixmap(dpi=150,alpha=False,colorspace=fitz.csRGB)
            image(Image.frombytes('RGB',(pix.width,pix.height),pix.samples),dst)
            meta.update(page_count=len(doc),has_embedded_images=any(doc.extract_image(x[0]) for page in doc for x in page.get_images()))
    elif kind=='IMG':
        with Image.open(path) as im:
            image(im,dst)
    else:
        length=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',str(path)]))
        meta['duration_seconds']=length
        if kind=='AUD':
            run('-i',path,'-filter_complex','aformat=channel_layouts=mono,showwavespic=s=480x270:colors=0xc084fc','-frames:v',1,dst)
        else:
            start=min(5,length/3)
            run('-ss',start,'-i',path,'-frames:v',1,'-vf','scale=480:-1','-quality',75,dst)
            if hover:
                run('-ss',start,'-i',path,'-t',3,'-vf','fps=8,scale=320:-1:flags=lanczos','-c:v','libwebp','-quality',65,'-compression_level',6,'-loop',0,'-an',hover)
    return meta

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('folder',type=Path)
    parser.add_argument('--hover',action='store_true')
    parser.add_argument('--r2',action='store_true')
    args=parser.parse_args()
    if args.r2:
        import boto3
        client=boto3.client('s3',endpoint_url=os.environ['R2_ENDPOINT'],region_name='auto')
    dest=root/('r2-stage' if args.r2 else 'public/thumbs')
    dest.mkdir(parents=True,exist_ok=True)
    (root/'media').mkdir(exist_ok=True)
    paths={p.name.lower():p for p in args.folder.rglob('*') if p.is_file()}
    count=0
    for i,r in enumerate(json.loads((root/'app/source_catalog.json').read_text(encoding='utf8'))):
        path=next((paths[n.lower()] for n in r['local_filenames'] if n.lower() in paths),None)
        if not path:
            continue
        with path.open('rb') as f:
            sha=hashlib.file_digest(f,'sha256').hexdigest()
        if r.get('local_sha256') and sha not in r['local_sha256']:
            print('Hash mismatch',i)
            continue
        dst=dest/(sha+'.webp')
        hover=dest/(sha+'-hover.webp') if args.hover and r['document_type']=='VID' else None
        meta=generate(path,r['document_type'],dst,hover)
        for k,file in [('thumbnail_url',dst),('hover_preview_url',hover)]:
            if file:
                if args.r2:
                    client.upload_file(str(file),os.environ['R2_BUCKET'],file.name,ExtraArgs={'ContentType':'image/webp'})
                    meta[k]=os.environ['R2_PUBLIC'].rstrip('/')+'/'+file.name
                else:
                    meta[k]='/thumbs/'+file.name
        meta['source_id']=r['source_id']
        (root/'media'/f'{i}.json').write_text(json.dumps(meta),encoding='utf8')
        count+=1
    print(count,'thumbnails')
if __name__=='__main__':
    main()

# Writes public/icons/icon{16,32,48,128}.png: a red dot with a soft warm-white
# ring on the Guido orange (#F28C28). Pure Python (zlib), no image libraries.
import struct, zlib, math, os
ORANGE=(0xF2,0x8C,0x28); RING=(0xFF,0xF8,0xF0); RED=(0xE5,0x39,0x35)
def blend(a,b,t): return tuple(round(a[i]+(b[i]-a[i])*t) for i in range(3))
def pixel(x,y,n):
    c=(n-1)/2; d=math.hypot(x-c,y-c)/(n/2)  # 0 centre … 1 edge
    r_corner=0.22*n; inset=min(x,y,n-1-x,n-1-y)
    # rounded-square background (transparent outside the corners)
    cx=min(max(x,r_corner),n-1-r_corner); cy=min(max(y,r_corner),n-1-r_corner)
    if math.hypot(x-cx,y-cy)>r_corner: return (0,0,0,0)
    col=ORANGE
    aa=1.5/n*2
    for radius,c2 in ((0.78,blend(ORANGE,RING,0.45)),(0.56,RING),(0.38,RED)):
        if d<radius: col=c2
        elif d<radius+aa: col=blend(c2,col,(d-radius)/aa) if False else blend(col,c2,1-(d-radius)/aa)
    return (*col,255)
def png(n,path):
    raw=b"".join(b"\x00"+b"".join(bytes(pixel(x,y,n)) for x in range(n)) for y in range(n))
    def chunk(t,d): return struct.pack(">I",len(d))+t+d+struct.pack(">I",zlib.crc32(t+d)&0xffffffff)
    data=b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",struct.pack(">IIBBBBB",n,n,8,6,0,0,0))+chunk(b"IDAT",zlib.compress(raw,9))+chunk(b"IEND",b"")
    open(path,"wb").write(data)
for n in (16,32,48,128): png(n,f"public/icons/icon{n}.png")
print("icons written")

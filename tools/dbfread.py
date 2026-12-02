import zipfile, struct, sys, json
def read(zpath):
    z = zipfile.ZipFile(zpath)
    b = z.read('ne_10m_populated_places.dbf')
    n, hl, rl = struct.unpack('<IHH', b[4:12])
    fields = []
    pos = 32
    while b[pos] != 0x0D:
        name = b[pos:pos+11].split(b'\0')[0].decode()
        ft = chr(b[pos+11]); fl = b[pos+16]
        fields.append((name, ft, fl)); pos += 32
    rows = []
    for i in range(n):
        r = b[hl + i*rl: hl + (i+1)*rl]
        if r[0:1] == b'*': continue
        o = 1; d = {}
        for name, ft, fl in fields:
            v = r[o:o+fl].decode('utf-8', 'replace').strip(); o += fl
            d[name] = v
        rows.append(d)
    return fields, rows
if __name__ == '__main__':
    f, rows = read(sys.argv[1])
    print(len(rows), [x[0] for x in f])
    for r in rows:
        if r['ADM0NAME'] in ('Taiwan',):
            print(r['NAME'], r['NAME_ZHT'], r['LATITUDE'], r['LONGITUDE'], r['POP_MAX'], r['SCALERANK'])

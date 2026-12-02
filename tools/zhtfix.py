# Simplified-to-traditional pairs learned from the place list itself, only from names written alike in both forms
# (at least half their characters the same, in place), and only for characters that the traditional names rarely
# use while they often use the other.
import sys, collections
sys.path.insert(0, sys.argv[2])
from dbfread import read
f, rows = read(sys.argv[1])
pairs = collections.defaultdict(collections.Counter)
inT = collections.Counter()
for r in rows:
    for ch in r['NAME_ZHT']:
        inT[ch] += 1
for r in rows:
    s, t = r['NAME_ZH'], r['NAME_ZHT']
    if s and t and len(s) == len(t) and s != t:
        same = sum(a == b for a, b in zip(s, t))
        if same * 2 >= len(s):
            for a, b in zip(s, t):
                if a != b:
                    pairs[a][b] += 1
m = {}
for a, c in pairs.items():
    b, n = c.most_common(1)[0]
    if n >= 2 and inT[b] >= 3 * max(inT[a], 1) and n >= 0.8 * sum(c.values()):
        m[a] = b
for bad in ('发', '那'):
    m.pop(bad, None)
# common one-to-one pairs in place names (none that stands for two traditional characters)
HAND = ('鸦鴉 韩韓 铜銅 银銀 头頭 岭嶺 阳陽 云雲 庆慶 广廣 长長 无無 滨濱 际際 县縣 镇鎮 乡鄉 桥橋 场場 坝壩 沟溝 庄莊 '
        '营營 盐鹽 张張 陈陳 刘劉 进進 运運 远遠 边邊 过過 来來 时時 鸡雞 鹤鶴 鸭鴨 顺順 领領 风風 飞飛 鱼魚 鲜鮮 黄黃 '
        '龟龜 两兩 严嚴 临臨 乐樂 书書 产產 亲親 仑崙 仓倉 会會 伟偉 侨僑 宝寶 实實 对對 寿壽 尧堯 岗崗 峡峽 带帶 庙廟 '
        '弯彎 弥彌 归歸 当當 护護 挥揮 数數 显顯 晋晉 杨楊 枣棗 树樹 栋棟 梦夢 楼樓 横橫 欢歡 汇匯 沧滄 泸瀘 浅淺 浑渾 '
        '涌湧 涛濤 润潤 渔漁 满滿 滦灤 灯燈 炉爐 点點 热熱 狮獅 独獨 环環 现現 琼瓊 电電 画畫 盘盤 码碼 离離 积積 '
        '穷窮 窑窯 粤粵 红紅 纪紀 线線 织織 经經 结結 绥綏 绵綿 联聯 聂聶 胜勝 艺藝 芜蕪 苍蒼 荆荊 荣榮 萧蕭 蓝藍 '
        '观觀 贵貴 赣贛 赵趙 轮輪 辽遼 迁遷 选選 遗遺 郑鄭 邻鄰 郸鄲 钟鐘 钢鋼 链鏈 闽閩 阁閣 阴陰 陆陸 陇隴 陕陝 '
        '隐隱 雾霧 静靜 顶頂 项項 颜顏 饶饒 驻駐 骏駿 鸟鳥 鸣鳴 鹏鵬 麦麥')
for pair in HAND.split():
    m.setdefault(pair[0], pair[1])
def fix(t):
    return ''.join(m.get(ch, ch) for ch in t)
if __name__ == '__main__':
    out = open(sys.argv[3], 'w', encoding='utf8')
    print(len(m), 'pairs:', ''.join(f'{a}{b} ' for a, b in sorted(m.items())), file=out)
    changed = 0
    for r in rows:
        t = r['NAME_ZHT']
        u = fix(t)
        if u != t and float(r['POP_MAX'] or 0) >= 10000:
            changed += 1
            if changed % 25 == 1:
                print(t, '->', u, r['NAME_EN'], file=out)
    print('changed', changed, file=out)

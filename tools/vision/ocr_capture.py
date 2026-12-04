#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""洛克桌宠 · 对战快照识别（一次性进程，由 Electron 主进程按需拉起）

协议：stdin 读一行配置 JSON（可空），stdout 输出一行结果 JSON。
数据：只读屏幕像素 → 本机 RapidOCR → 本地图鉴词典匹配 → JSON。
边界：不出网、不读内存、不模拟键鼠、不落盘截图（除非显式开启 debugSave）。
"""
import sys, json, io, time, re, os

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', newline='\n')


def read_config():
    try:
        line = sys.stdin.readline()
        return json.loads(line) if line.strip() else {}
    except Exception:
        return {}


def grab(region=None, image_path=None):
    """GDI 抓屏或读取测试图，返回 RGB 图像。region = [x, y, w, h] 或 None 全屏。"""
    from PIL import Image, ImageGrab
    if image_path:
        return Image.open(image_path).convert('RGB')
    if region and len(region) == 4:
        x, y, w, h = [int(v) for v in region]
        return ImageGrab.grab(bbox=(x, y, x + w, y + h)).convert('RGB')
    return ImageGrab.grab(all_screens=False).convert('RGB')


def run_ocr(img):
    from rapidocr_onnxruntime import RapidOCR
    import numpy as np
    engine = RapidOCR()
    res, _ = engine(np.array(img))
    lines = []
    for item in (res or []):
        if not isinstance(item, (list, tuple)) or len(item) < 3:
            continue
        box, text, score = item[0], str(item[1]), item[2]
        try:
            conf = float(score)
        except (TypeError, ValueError):
            conf = 0.0
        xs = [p[0] for p in box] if isinstance(box, list) else []
        ys = [p[1] for p in box] if isinstance(box, list) else []
        lines.append({
            'text': text, 'conf': round(conf, 3),
            'x': round(min(xs)) if xs else 0,
            'y': round(min(ys)) if ys else 0,
            'w': round(max(xs) - min(xs)) if xs else 0,
            'h': round(max(ys) - min(ys)) if ys else 0,
        })
    return lines


def load_lexicon(root):
    """从本地 data/*.json 构建精灵名/别名/技能名/属性词典。"""
    spirits = {}
    skill_map = {}
    try:
        with open(os.path.join(root, 'data', 'spirits.json'), encoding='utf-8') as f:
            d = json.load(f)
        for sp in d.get('spirits', []):
            spirits[sp['id']] = sp
            for nm in [sp.get('name')] + list(sp.get('aliases') or []):
                if nm:
                    skill_map[str(nm)] = ('spirit', sp['id'])
            for sk in sp.get('skills') or []:
                if sk.get('name'):
                    skill_map.setdefault(str(sk['name']), ('skill', sp['id']))
    except Exception:
        pass
    areas = {}
    try:
        with open(os.path.join(root, 'data', 'areas.json'), encoding='utf-8') as f:
            ad = json.load(f)
        for a in ad.get('areas', []):
            for nm in [a.get('name')] + list(a.get('aliases') or []):
                if nm:
                    skill_map.setdefault(str(nm), ('area', a['id']))
            areas[a['id']] = a.get('name')
    except Exception:
        pass
    return spirits, skill_map, areas


def strip_space(s):
    return re.sub(r'\s+', '', str(s or ''))


def parse(lines, spirits, lexicon, areas):
    """把 OCR 行结构化为：精灵命中、技能命中、血量数字、区域线索。"""
    hits = []
    for ln in lines:
        t = strip_space(ln['text']).lower()
        for name, (kind, ref) in lexicon.items():
            key = strip_space(name).lower()
            if key and key in t:
                hits.append({'kind': kind, 'name': name, 'ref': ref,
                             'conf': ln['conf'], 'text': ln['text'],
                             'x': ln['x'], 'y': ln['y']})
                break
    # 血量形如 45/60 或 45/60，取成对数字
    hp = []
    for ln in lines:
        for m in re.finditer(r'(\d{1,4})\s*[/\－—]\s*(\d{1,4})', ln['text']):
            hp.append({'cur': int(m.group(1)), 'max': int(m.group(2)),
                       'text': ln['text'], 'y': ln['y']})

    # 去重：同名同类只保留置信度最高的一条
    seen = {}
    for h in hits:
        k = (h['kind'], h['name'])
        if k not in seen or h['conf'] > seen[k]['conf']:
            seen[k] = h
    uniq = sorted(seen.values(), key=lambda x: -x['conf'])

    spirit_hits = [h for h in uniq if h['kind'] == 'spirit']
    skill_hits = [h for h in uniq if h['kind'] == 'skill']
    area_hits = [h for h in uniq if h['kind'] == 'area']

    # 精灵基础信息（克制关系由前端按本地 elementChart 计算，数据只在 JSON）
    advice = []
    for h in spirit_hits[:2]:
        sp = spirits.get(h['ref']) or {}
        advice.append({
            'name': h['name'], 'element': sp.get('element'),
            'subElement': sp.get('subElement'),
        })
    return {
        'spirits': spirit_hits[:6],
        'skills': skill_hits[:8],
        'areas': area_hits[:4],
        'hp': hp[:6],
        'advice': advice,
        'lines': lines[:40],
    }


def main():
    cfg = read_config()
    root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
    out = {'ok': False, 'ts': int(time.time() * 1000), 'engine': 'rapidocr-onnxruntime'}
    try:
        t0 = time.time()
        img = grab(cfg.get('region'), cfg.get('imagePath'))
        out['image'] = {'w': img.width, 'h': img.height}
        if cfg.get('debugSave'):
            p = os.path.join(root, 'config', '_vision_debug.png')
            img.save(p)
            out['debugPath'] = p
        lines = run_ocr(img)
        spirits, lexicon, areas = load_lexicon(root)
        parsed = parse(lines, spirits, lexicon, areas)
        out.update(ok=True, linesCount=len(lines), ms=round((time.time() - t0) * 1000), **parsed)
    except Exception as e:
        out['error'] = str(e)
    sys.stdout.write(json.dumps(out, ensure_ascii=False) + '\n')
    sys.stdout.flush()


if __name__ == '__main__':
    main()

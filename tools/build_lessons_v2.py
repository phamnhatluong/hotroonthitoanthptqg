#!/usr/bin/env python3
"""Sinh js/data-lessons-v2.js: bài học viết lại cho người mất gốc.
Mọi đáp án số được TÍNH LẠI bằng Fraction/math và so với đáp án ghi tay (assert):
nếu lệch, script dừng và không ghi tệp. Chạy: python3 -I tools/build_lessons_v2.py
"""
import json, math, os, random
from fractions import Fraction as F

random.seed(7)
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'js', 'data-lessons-v2.js')


def ft(x):
    x = F(x)
    if x.denominator == 1:
        return str(x.numerator)
    s = '-' if x < 0 else ''
    return s + r'\frac{%d}{%d}' % (abs(x.numerator), x.denominator)


def chk(got, expect):
    assert got == expect, 'LỆCH: tính được %r, ghi tay %r' % (got, expect)


def ex(title, q, steps, check, ans, level='Tầng 1'):
    return {'title': title, 'q': q, 'steps': [{'do': a, 'why': b} for a, b in steps], 'check': check, 'ans': ans, 'level': level}


def pr(q, ans, sol):
    return {'q': q, 'ans': ans, 'sol': sol}


L = {}

# ============================================================ 1. PHÂN SỐ
a = F(1, 2) + F(1, 3); chk(ft(a), r'\frac{5}{6}')
b = F(3, 4) - F(5, 6); chk(ft(b), r'-\frac{1}{12}')
c = F(2, 3) / F(4, 9); chk(ft(c), r'\frac{3}{2}')
d = F(1, 2) + F(2, 3) * F(3, 4) - 1; chk(ft(d), '0')
p = [F(1, 5) + F(2, 5), F(1, 4) + F(1, 6), F(5, 6) - F(1, 3), F(2, 3) * F(3, 5), F(3, 4) / F(3, 8)]
chk([ft(x) for x in p], [r'\frac{3}{5}', r'\frac{5}{12}', r'\frac{1}{2}', r'\frac{2}{5}', '2'])
s2 = [F(2, 3) + F(3, 4) - F(5, 6), F(-2, 5) * F(15, 8), F(1, 2) / (F(3, 4) - F(1, 4))]
chk([ft(x) for x in s2], [r'\frac{7}{12}', r'-\frac{3}{4}', '1'])
tele = sum(F(1, k * (k + 1)) for k in range(1, 5)); chk(ft(tele), r'\frac{4}{5}')
x1 = F(5, 6) - F(2, 3); chk(ft(x1), r'\frac{1}{6}')
x2 = F(5, 9) * F(3, 5); chk(ft(x2), r'\frac{1}{3}')
L['g09-phan-so'] = {
    'prereq': ['Bảng cửu chương, nhân và chia số nguyên.', 'Ước chung lớn nhất (ƯCLN) và bội chung nhỏ nhất (BCNN) của hai số nhỏ.', 'Cộng, trừ số nguyên âm (ví dụ $3-5=-2$).'],
    'intro': [
        'Hãy nghĩ tới một chiếc bánh được cắt thành $6$ phần bằng nhau. Bạn ăn $5$ phần: bạn đã ăn $\\dfrac{5}{6}$ chiếc bánh. Số **dưới** gạch (mẫu) cho biết bánh được chia thành mấy phần bằng nhau; số **trên** gạch (tử) cho biết bạn lấy mấy phần.',
        '**Vì sao cộng phân số phải cùng mẫu?** Chỉ khi các phần có *cùng kích thước* ta mới cộng số phần với nhau được. $\\dfrac12$ chiếc bánh (nửa cái) và $\\dfrac13$ chiếc bánh (một phần ba) là hai miếng to nhỏ khác nhau, nên phải cắt lại cả hai thành miếng $\\dfrac16$ rồi mới đếm. Việc cắt lại đó chính là **quy đồng**.',
        '**Vì sao chia phân số lại là nhân với nghịch đảo?** $\\dfrac23:\\dfrac49$ hỏi "$\\dfrac49$ nằm trong $\\dfrac23$ mấy lần?". Lật phân số chia ($\\dfrac49\\to\\dfrac94$) rồi nhân cho cùng kết quả; bạn có thể kiểm tra bằng số thập phân ở ví dụ 3.'],
    'symbols': [{'s': '$\\dfrac{a}{b}$', 'd': '$a$ là tử số, $b$ là mẫu số và **bắt buộc** $b\\ne0$ (không thể chia bánh thành $0$ phần).'}, {'s': 'BCNN', 'd': 'Số nhỏ nhất chia hết cho cả hai mẫu; dùng làm mẫu chung cho gọn.'}, {'s': 'Phân số nghịch đảo', 'd': 'Của $\\dfrac{c}{d}$ là $\\dfrac{d}{c}$ (đổi chỗ tử và mẫu, $c\\ne0$).'}],
    'types': [
        {'name': 'Cộng/trừ phân số khác mẫu', 'signs': 'Đề có dấu $+$ hoặc $-$ giữa các phân số mà mẫu khác nhau.', 'method': ['Tìm BCNN của các mẫu.', 'Đổi mỗi phân số về mẫu đó (nhân cả tử và mẫu với cùng một số).', 'Cộng/trừ các tử, giữ nguyên mẫu.', 'Rút gọn nếu được.']},
        {'name': 'Nhân/chia phân số', 'signs': 'Đề có dấu $\\times$ hoặc $:$.', 'method': ['Chia: đổi thành nhân với nghịch đảo.', 'Nhân tử với tử, mẫu với mẫu (rút gọn chéo trước nếu được).', 'Rút gọn kết quả.']},
        {'name': 'Biểu thức hỗn hợp', 'signs': 'Có nhiều phép tính và dấu ngoặc.', 'method': ['Ngoặc trước; rồi nhân/chia; cuối cùng cộng/trừ (từ trái sang phải).']}],
    'examples': [
        ex('Cộng hai phân số khác mẫu', 'Tính $\\dfrac12+\\dfrac13$.', [
            ('BCNN$(2,3)=6$.', 'Mẫu chung nhỏ nhất để cả hai phân số đổi được.'),
            ('$\\dfrac12=\\dfrac{3}{6}$ và $\\dfrac13=\\dfrac{2}{6}$.', 'Nhân cả tử và mẫu với cùng số thì giá trị không đổi ($\\dfrac12\\cdot\\dfrac33$ và $\\dfrac13\\cdot\\dfrac22$).'),
            ('$\\dfrac36+\\dfrac26=\\dfrac56$.', 'Cùng mẫu rồi nên cộng tử, giữ mẫu.')],
            '$0{,}5+0{,}333\\ldots=0{,}8333\\ldots$ và $5:6=0{,}8333\\ldots$ ✓', '$' + ft(a) + '$'),
        ex('Trừ ra số âm', 'Tính $\\dfrac34-\\dfrac56$.', [
            ('BCNN$(4,6)=12$.', 'Mẫu chung.'), ('$\\dfrac{9}{12}-\\dfrac{10}{12}$.', '$\\dfrac34=\\dfrac{9}{12}$, $\\dfrac56=\\dfrac{10}{12}$.'), ('$=\\dfrac{9-10}{12}=-\\dfrac1{12}$.', 'Tử $9<10$ nên kết quả âm.')],
            '$0{,}75-0{,}8333=-0{,}0833=-\\dfrac1{12}$ ✓', '$' + ft(b) + '$'),
        ex('Chia phân số', 'Tính $\\dfrac23:\\dfrac49$.', [
            ('$\\dfrac23:\\dfrac49=\\dfrac23\\cdot\\dfrac94$.', 'Chia cho phân số = nhân với nghịch đảo.'),
            ('$=\\dfrac{2\\cdot9}{3\\cdot4}=\\dfrac{18}{12}$.', 'Tử nhân tử, mẫu nhân mẫu.'), ('$=\\dfrac32$.', 'Rút gọn cho $6$.')],
            '$0{,}667:0{,}444\\approx1{,}5$ ✓', '$' + ft(c) + '$'),
        ex('Thứ tự phép tính', 'Tính $\\dfrac12+\\dfrac23\\cdot\\dfrac34-1$.', [
            ('Nhân trước: $\\dfrac23\\cdot\\dfrac34=\\dfrac12$.', 'Nhân/chia ưu tiên hơn cộng/trừ.'), ('$\\dfrac12+\\dfrac12-1$.', 'Thay kết quả vừa tính.'), ('$=1-1=0$.', 'Cộng trừ từ trái sang phải.')],
            'Thử bằng máy tính hoặc số thập phân: $0{,}5+0{,}5-1=0$ ✓', '$' + ft(d) + '$', 'Tầng 2')],
    'casio': {'when': 'Dùng để **kiểm tra** kết quả sau khi đã tự tính.', 'steps': ['Vào ứng dụng **Calculate** (MENU).', 'Nhập phân số bằng phím phân số của máy (không gõ dấu "/" như số thập phân).', 'Nhấn phím thực hiện; dùng phím chuyển dạng của máy để đổi giữa phân số và số thập phân.'], 'limit': 'Máy hiển thị đúng kết quả nhưng **không cho biết cách làm**; bài tự luận vẫn phải trình bày bước quy đồng. Hướng dẫn này đối chiếu ở mức menu, chưa thử trên máy thật.'},
    'mistakes': ['Cộng cả tử lẫn mẫu: $\\dfrac12+\\dfrac13\\ne\\dfrac25$ (đúng là $\\dfrac56$).', 'Quên nhân cả **tử** khi đổi mẫu.', 'Khi chia, lật nhầm phân số bị chia thay vì phân số chia.', 'Quên rút gọn kết quả.'],
    'practice': {
        'Tầng 1 – Mất gốc': [pr('$\\dfrac15+\\dfrac25$', '$' + ft(p[0]) + '$', 'Cùng mẫu: $\\dfrac{1+2}{5}$.'), pr('$\\dfrac14+\\dfrac16$', '$' + ft(p[1]) + '$', 'Mẫu chung $12$: $\\dfrac3{12}+\\dfrac2{12}$.'), pr('$\\dfrac56-\\dfrac13$', '$' + ft(p[2]) + '$', '$\\dfrac56-\\dfrac26=\\dfrac36=\\dfrac12$.'), pr('$\\dfrac23\\cdot\\dfrac35$', '$' + ft(p[3]) + '$', '$\\dfrac{6}{15}=\\dfrac25$.'), pr('$\\dfrac34:\\dfrac38$', '$' + ft(p[4]) + '$', '$\\dfrac34\\cdot\\dfrac83=2$.')],
        'Tầng 2 – Nắm vững': [pr('$\\dfrac23+\\dfrac34-\\dfrac56$', '$' + ft(s2[0]) + '$', 'Mẫu chung $12$: $\\dfrac{8+9-10}{12}$.'), pr('$\\left(-\\dfrac25\\right)\\cdot\\dfrac{15}{8}$', '$' + ft(s2[1]) + '$', 'Rút gọn chéo: $-\\dfrac{2\\cdot15}{5\\cdot8}=-\\dfrac{30}{40}$.'), pr('$\\dfrac12:\\left(\\dfrac34-\\dfrac14\\right)$', '$' + ft(s2[2]) + '$', 'Ngoặc trước: $\\dfrac12$; rồi $\\dfrac12:\\dfrac12=1$.')],
        'Tầng 3 – Luyện thi': [pr('$\\dfrac1{1\\cdot2}+\\dfrac1{2\\cdot3}+\\dfrac1{3\\cdot4}+\\dfrac1{4\\cdot5}$', '$' + ft(tele) + '$', 'Viết $\\dfrac1{k(k+1)}=\\dfrac1k-\\dfrac1{k+1}$; các số hạng ở giữa triệt tiêu, còn $1-\\dfrac15$.'), pr('Tìm $x$: $x+\\dfrac23=\\dfrac56$', '$x=' + ft(x1) + '$', '$x=\\dfrac56-\\dfrac46=\\dfrac16$.'), pr('Tìm $x$: $x:\\dfrac35=\\dfrac59$', '$x=' + ft(x2) + '$', '$x=\\dfrac59\\cdot\\dfrac35=\\dfrac{15}{45}=\\dfrac13$.')]},
    'selfcheck': [{'q': 'Vì sao $\\dfrac12+\\dfrac13$ không bằng $\\dfrac25$?', 'a': 'Vì hai miếng khác kích thước; phải quy đồng về $\\dfrac36+\\dfrac26$ rồi mới cộng tử.'}, {'q': 'Muốn chia cho $\\dfrac47$ ta làm gì?', 'a': 'Nhân với $\\dfrac74$.'}, {'q': 'Mẫu số có được bằng $0$ không?', 'a': 'Không.'}]}

# ============================================================ 2. PT BẬC NHẤT
def lin(a, b, c, d):  # ax+b = cx+d
    return F(d - b) / F(a - c)
assert lin(3, 5, 0, 20) == 5
assert lin(2, -6, 1, 4) == 10      # 2(x-3)=x+4
assert F(5, 6) * 6 == 5 and lin(F(5, 6), 0, 0, 5) == 6   # x/2+x/3=5
assert lin(-2, 5, 0, 11) == -3
for x in (-3, 0, 4, F(1, 2)):
    assert (2 * x + 3 == 2 * x + 5) is False
pp = [lin(1, 4, 0, 10), lin(2, -1, 0, 9), lin(5, 0, 3, 8), lin(-3, 2, 0, 11)]
chk([ft(v) for v in pp], ['6', '5', '4', '-3'])
q2 = [lin(4, -3, 1, 9), lin(F(1, 2), 1, 0, 4), lin(3, 0, 5, 0)]
chk([ft(v) for v in q2], ['4', '6', '0'])
assert lin(2, -6, 0, 0) == 3 and lin(5, -10, 3, 4) == 7        # 2(x-3)=0 ; 5x-10=3x+4
L['g09-pt-bac-nhat'] = {
    'prereq': ['Cộng, trừ, nhân số nguyên (kể cả số âm).', 'Quy tắc rút gọn phân số.', 'Phá ngoặc: $a(b+c)=ab+ac$.'],
    'intro': ['Phương trình giống một chiếc **cân thăng bằng**: vế trái bằng vế phải. Muốn cân vẫn thăng bằng, cái gì làm với bên này phải làm với bên kia. Giải phương trình là làm cho $x$ đứng **một mình** ở một bên.', '**Chuyển vế đổi dấu** thực chất là: cộng (hoặc trừ) cùng một số vào cả hai vế. Ví dụ $x+3=7$: trừ $3$ ở cả hai vế được $x=4$; ta thường nói gọn là "chuyển $+3$ sang phải thành $-3$".', 'Phương trình $ax+b=0$ với $a\\ne0$ luôn có **đúng một** nghiệm $x=-\\dfrac ba$. Nếu sau khi rút gọn $x$ biến mất, phương trình hoặc vô nghiệm hoặc nghiệm đúng với mọi $x$.'],
    'symbols': [{'s': '$x$', 'd': 'Ẩn số – số cần tìm.'}, {'s': 'Nghiệm', 'd': 'Giá trị của $x$ làm hai vế bằng nhau.'}, {'s': '$S$', 'd': 'Tập nghiệm: tập hợp mọi nghiệm; viết $S=\\{5\\}$, $S=\\varnothing$ (vô nghiệm).'}],
    'types': [
        {'name': 'Dạng $ax+b=c$', 'signs': 'Chỉ có một $x$, hệ số rõ ràng.', 'method': ['Chuyển $b$ sang vế phải (đổi dấu).', 'Chia hai vế cho $a$.']},
        {'name': 'Có ngoặc hoặc $x$ ở hai vế', 'signs': 'Có $2(x-3)$ hoặc $3x+1=x+7$.', 'method': ['Phá ngoặc.', 'Gom các số hạng chứa $x$ về một vế, số còn lại về vế kia.', 'Thu gọn rồi chia cho hệ số của $x$.']},
        {'name': 'Có phân số', 'signs': 'Có $\\dfrac x2$, $\\dfrac{x+1}3$…', 'method': ['Nhân hai vế với BCNN các mẫu để khử mẫu.', 'Giải như dạng trên.']}],
    'examples': [
        ex('Dạng cơ bản', 'Giải $3x+5=20$.', [('$3x=20-5=15$.', 'Chuyển $+5$ sang vế phải thành $-5$.'), ('$x=15:3=5$.', 'Chia hai vế cho hệ số của $x$.')], 'Thay $x=5$: $3\\cdot5+5=20$ ✓', '$x=5$'),
        ex('Có ngoặc, $x$ hai vế', 'Giải $2(x-3)=x+4$.', [('$2x-6=x+4$.', 'Phá ngoặc: nhân $2$ cho cả $x$ và $-3$.'), ('$2x-x=4+6$.', 'Gom $x$ về trái, số về phải (đổi dấu khi chuyển).'), ('$x=10$.', 'Thu gọn.')], 'Thay $x=10$: vế trái $2\\cdot7=14$, vế phải $10+4=14$ ✓', '$x=10$'),
        ex('Có phân số', 'Giải $\\dfrac x2+\\dfrac x3=5$.', [('Nhân hai vế với $6$: $3x+2x=30$.', 'BCNN$(2,3)=6$ khử hết mẫu.'), ('$5x=30$.', 'Cộng hai hạng tử đồng dạng.'), ('$x=6$.', 'Chia cho $5$.')], 'Thay $x=6$: $3+2=5$ ✓', '$x=6$', 'Tầng 2'),
        ex('Trường hợp đặc biệt', 'Giải $2x+3=2x+5$.', [('$2x-2x=5-3$.', 'Gom $x$ về một vế.'), ('$0=2$ (vô lý).', '$x$ biến mất và còn mệnh đề sai.'), ('Phương trình **vô nghiệm**, $S=\\varnothing$.', 'Không giá trị nào của $x$ làm hai vế bằng nhau.')], 'Thử $x=1$: $5\\ne7$; thử $x=-2$: $-1\\ne1$ ✓', '$S=\\varnothing$', 'Tầng 2')],
    'casio': {'when': 'Kiểm tra nghiệm bằng cách thế vào, hoặc dùng chức năng giải phương trình (SOLVE) nếu máy có.', 'steps': ['Nhập vế trái với $x$ là biến của máy; thế giá trị nghiệm vừa tìm.', 'So sánh với vế phải.'], 'limit': 'SOLVE chỉ cho nghiệm số; bài tự luận cần trình bày biến đổi. Chưa thử trên máy thật.'},
    'mistakes': ['Chuyển vế **không đổi dấu**.', 'Phá ngoặc chỉ nhân cho số hạng đầu: $2(x-3)\\ne2x-3$.', 'Khử mẫu mà quên nhân cho vế phải.', 'Quên thử lại nghiệm.'],
    'practice': {
        'Tầng 1 – Mất gốc': [pr('$x+4=10$', '$x=%s$' % ft(pp[0]), '$x=10-4$.'), pr('$2x-1=9$', '$x=%s$' % ft(pp[1]), '$2x=10$, $x=5$.'), pr('$5x=3x+8$', '$x=%s$' % ft(pp[2]), '$2x=8$.'), pr('$-3x+2=11$', '$x=%s$' % ft(pp[3]), '$-3x=9$, $x=-3$.')],
        'Tầng 2 – Nắm vững': [pr('$4x-3=x+9$', '$x=%s$' % ft(q2[0]), '$3x=12$.'), pr('$\\dfrac x2+1=4$', '$x=%s$' % ft(q2[1]), '$\\dfrac x2=3$.'), pr('$3x=5x$', '$x=%s$' % ft(q2[2]), '$-2x=0$.')],
        'Tầng 3 – Luyện thi': [pr('$2(x-3)=0$', '$x=3$', 'Chia hai vế cho $2$ trước cho gọn.'), pr('$5x-10=3x+4$', '$x=7$', '$2x=14$.'), pr('Tìm $m$ để $x=2$ là nghiệm của $3x+m=10$.', '$m=4$', 'Thay $x=2$: $6+m=10$.')]},
    'selfcheck': [{'q': '"Chuyển vế đổi dấu" thực chất là gì?', 'a': 'Cộng/trừ cùng một số vào cả hai vế.'}, {'q': 'Khi nào phương trình vô nghiệm?', 'a': 'Khi thu gọn, $x$ biến mất và còn mệnh đề sai (ví dụ $0=2$).'}]}
assert 3 * 2 + 4 == 10    # m=4

# ============================================================ 3. HẰNG ĐẲNG THỨC
def same(f, g):
    for _ in range(12):
        x = random.randint(-30, 30)
        assert f(x) == g(x), (x, f(x), g(x))
same(lambda x: (x + 3) ** 2, lambda x: x * x + 6 * x + 9)
same(lambda x: (2 * x - 1) ** 2, lambda x: 4 * x * x - 4 * x + 1)
same(lambda x: (x - 4) * (x + 4), lambda x: x * x - 16)
same(lambda x: x * x - 6 * x + 9, lambda x: (x - 3) ** 2)
same(lambda x: 4 * x * x - 25, lambda x: (2 * x - 5) * (2 * x + 5))
same(lambda x: x ** 3 - 8, lambda x: (x - 2) * (x * x + 2 * x + 4))
same(lambda x: x * x - 5 * x + 6, lambda x: (x - 2) * (x - 3))
same(lambda x: x ** 4 - 1, lambda x: (x - 1) * (x + 1) * (x * x + 1))
same(lambda x: x ** 3 + 27, lambda x: (x + 3) * (x * x - 3 * x + 9))
same(lambda x: 9 * x * x + 12 * x + 4, lambda x: (3 * x + 2) ** 2)
assert 101 ** 2 == 10201 and 99 ** 2 == 9801 and 51 * 49 == 2499 and 1 ** 0 == 1
assert 100 ** 2 + 2 * 100 + 1 == 10201 and 100 ** 2 - 2 * 100 + 1 == 9801 and 50 ** 2 - 1 == 2499
assert 2024 ** 2 - 2023 ** 2 == 2024 + 2023 == 4047
same(lambda x: x * x + 7 * x + 12, lambda x: (x + 3) * (x + 4))
L['g09-hang-dang-thuc'] = {
    'prereq': ['Phá ngoặc và nhân đa thức: $(a+b)(c+d)=ac+ad+bc+bd$.', 'Bình phương một số, đặc biệt là số âm: $(-3)^2=9$.', 'Cộng hạng tử đồng dạng.'],
    'intro': ['**Hằng đẳng thức** là những đẳng thức luôn đúng với mọi giá trị của chữ. Chúng giúp mở ngoặc nhanh và, quan trọng hơn, giúp **gộp ngược** một biểu thức thành tích (phân tích thành nhân tử) – kỹ năng dùng khắp nơi: giải phương trình, rút gọn phân thức, rút gọn căn.', 'Hãy tự thấy vì sao $(a+b)^2\\ne a^2+b^2$: $(a+b)^2=(a+b)(a+b)=a^2+ab+ba+b^2=a^2+2ab+b^2$. Phần $2ab$ chính là hai "tích chéo" mà người mới học hay quên. Thử $a=1,b=2$: $(1+2)^2=9$ còn $1^2+2^2=5$.', '**Cách nhận ra:** nhìn số hạng đầu và cuối có phải là bình phương không, rồi kiểm tra số hạng giữa có bằng $2\\times$ tích hai "gốc" không.'],
    'symbols': [{'s': '$a,b$', 'd': 'Có thể là số, chữ hay cả biểu thức: với $(2x-1)^2$ thì $a=2x$, $b=1$.'}, {'s': 'Nhân tử', 'd': 'Các thừa số khi viết biểu thức dưới dạng tích.'}],
    'types': [
        {'name': 'Khai triển bình phương', 'signs': '$(\\ldots\\pm\\ldots)^2$.', 'method': ['Xác định $a$ và $b$.', 'Viết $a^2\\pm2ab+b^2$ rồi thay vào.', 'Cẩn thận dấu và hệ số khi $a$ hoặc $b$ có hệ số.']},
        {'name': 'Hiệu hai bình phương', 'signs': 'Dạng $\\square^2-\\triangle^2$, ví dụ $4x^2-25$.', 'method': ['Viết mỗi số hạng thành bình phương: $(2x)^2-5^2$.', 'Áp dụng $a^2-b^2=(a-b)(a+b)$.']},
        {'name': 'Tách hạng tử $x^2+sx+p$', 'signs': 'Tam thức bậc hai không phải bình phương hoàn hảo.', 'method': ['Tìm hai số có **tích** bằng $p$ và **tổng** bằng $s$.', 'Viết $(x+u)(x+v)$.']}],
    'examples': [
        ex('Khai triển', 'Khai triển $(2x-1)^2$.', [('$a=2x$, $b=1$.', 'Nhìn ra gốc của hai bình phương.'), ('$a^2-2ab+b^2=(2x)^2-2\\cdot2x\\cdot1+1^2$.', 'Dấu trừ trong ngoặc nên số hạng giữa mang dấu trừ.'), ('$=4x^2-4x+1$.', '$(2x)^2=4x^2$ (cả $2$ cũng bình phương).')], 'Thử $x=1$: $(2-1)^2=1$ và $4-4+1=1$ ✓', '$4x^2-4x+1$'),
        ex('Hiệu hai bình phương', 'Phân tích $4x^2-25$.', [('$4x^2=(2x)^2$ và $25=5^2$.', 'Nhận ra hai bình phương.'), ('$=(2x-5)(2x+5)$.', '$a^2-b^2=(a-b)(a+b)$.')], 'Nhân lại: $(2x-5)(2x+5)=4x^2-25$ ✓. Thử $x=3$: $36-25=11$, $1\\cdot11=11$ ✓', '$(2x-5)(2x+5)$'),
        ex('Tách hạng tử', 'Phân tích $x^2-5x+6$.', [('Tìm hai số tích $6$, tổng $-5$.', 'Cần $u\\cdot v=6$ và $u+v=-5$.'), ('Các cặp tích $6$: $(1,6),(2,3),(-1,-6),(-2,-3)$; chỉ $(-2)+(-3)=-5$.', 'Liệt kê cho chắc.'), ('$=(x-2)(x-3)$.', 'Ghi theo dạng $(x+u)(x+v)$.')], 'Thử $x=0$: $6=(-2)(-3)$ ✓; $x=1$: $2=(-1)(-2)$ ✓', '$(x-2)(x-3)$', 'Tầng 2'),
        ex('Tính nhanh', 'Tính $101^2$ và $51\\cdot49$ không dùng máy.', [('$101^2=(100+1)^2=10000+200+1=10201$.', 'Tách $101=100+1$.'), ('$51\\cdot49=(50+1)(50-1)=2500-1=2499$.', 'Hiệu hai bình phương.')], 'Dùng máy tính: $10201$ và $2499$ ✓', '$10201$ và $2499$', 'Tầng 2')],
    'casio': None,
    'mistakes': ['$(a+b)^2=a^2+b^2$ (thiếu $2ab$).', 'Bỏ sót hệ số: $(2x)^2=4x^2$, không phải $2x^2$.', 'Nhầm dấu số hạng giữa: $(a-b)^2=a^2-2ab+b^2$.', 'Nhầm hiệu hai lập phương với lập phương của hiệu.'],
    'practice': {
        'Tầng 1 – Mất gốc': [pr('Khai triển $(x+3)^2$', '$x^2+6x+9$', '$a=x,b=3$: $x^2+2\\cdot x\\cdot3+9$.'), pr('Khai triển $(x-4)(x+4)$', '$x^2-16$', 'Hiệu hai bình phương.'), pr('Phân tích $x^2-6x+9$', '$(x-3)^2$', '$x^2-2\\cdot x\\cdot3+3^2$.')],
        'Tầng 2 – Nắm vững': [pr('Phân tích $9x^2+12x+4$', '$(3x+2)^2$', '$(3x)^2+2\\cdot3x\\cdot2+2^2$.'), pr('Phân tích $x^3-8$', '$(x-2)(x^2+2x+4)$', '$a^3-b^3=(a-b)(a^2+ab+b^2)$ với $a=x,b=2$.'), pr('Phân tích $x^2+7x+12$', '$(x+3)(x+4)$', 'Tích $12$, tổng $7$: $3$ và $4$.')],
        'Tầng 3 – Luyện thi': [pr('Phân tích $x^4-1$ thành ba nhân tử', '$(x-1)(x+1)(x^2+1)$', '$x^4-1=(x^2-1)(x^2+1)$ rồi phân tích tiếp $x^2-1$.'), pr('Phân tích $x^3+27$', '$(x+3)(x^2-3x+9)$', '$a^3+b^3=(a+b)(a^2-ab+b^2)$.'), pr('Tính nhanh $2024^2-2023^2$', '$4047$', '$(2024-2023)(2024+2023)=1\\cdot4047$.')]},
    'selfcheck': [{'q': 'Vì sao $(a+b)^2\\ne a^2+b^2$?', 'a': 'Vì khi nhân $(a+b)(a+b)$ còn hai tích chéo $ab+ba=2ab$.'}, {'q': 'Khi nào dùng được $a^2-b^2=(a-b)(a+b)$?', 'a': 'Khi biểu thức là hiệu của hai bình phương.'}]}

# ============================================================ 4. CĂN BẬC HAI
def near(a, b): assert math.isclose(a, b, rel_tol=1e-12), (a, b)
near(math.sqrt(48), 4 * math.sqrt(3))
near(math.sqrt(12) + math.sqrt(27) - math.sqrt(3), 4 * math.sqrt(3))
near(math.sqrt(8) * math.sqrt(2), 4)
near(1 / (math.sqrt(3) - 1), (math.sqrt(3) + 1) / 2)
near(6 / (math.sqrt(5) + math.sqrt(2)), 2 * (math.sqrt(5) - math.sqrt(2)))
near(math.sqrt((-3) ** 2), 3)
near(math.sqrt(50) - math.sqrt(18), 2 * math.sqrt(2))
near(math.sqrt(45) / math.sqrt(5), 3)
near((math.sqrt(2) + 1) * (math.sqrt(2) - 1), 1)
near(math.sqrt(7 + 4 * math.sqrt(3)), 2 + math.sqrt(3))
near(1 / (math.sqrt(2) + 1) + 1 / (math.sqrt(3) + math.sqrt(2)), math.sqrt(3) - 1)
L['g09-can-bac-hai'] = {
    'prereq': ['Bình phương và các số chính phương: $1,4,9,16,25,36,49,64,81,100,121,144$.', 'Phân tích một số ra thừa số nguyên tố.', 'Hằng đẳng thức $a^2-b^2=(a-b)(a+b)$.'],
    'intro': ['$\\sqrt{a}$ (với $a\\ge0$) là số **không âm** mà bình phương lên được $a$. Ví dụ $\\sqrt{25}=5$ vì $5^2=25$ (không phải $-5$, vì căn bậc hai số học luôn $\\ge0$).', 'Điều kiện để $\\sqrt{A}$ có nghĩa: $A\\ge0$. Ví dụ $\\sqrt{x-2}$ có nghĩa khi $x\\ge2$.', '**Rút gọn căn** là kéo thừa số chính phương ra ngoài: $\\sqrt{48}=\\sqrt{16\\cdot3}=4\\sqrt3$. **Trục căn thức** là biến mẫu có căn thành mẫu số nguyên bằng cách nhân tử và mẫu với **biểu thức liên hợp** (đổi dấu giữa hai số hạng) để dùng $(a-b)(a+b)=a^2-b^2$.'],
    'symbols': [{'s': '$\\sqrt{A}$', 'd': 'Căn bậc hai số học của $A$, chỉ xác định khi $A\\ge0$, kết quả $\\ge0$.'}, {'s': '$|a|$', 'd': 'Giá trị tuyệt đối: $|a|=a$ nếu $a\\ge0$, $|a|=-a$ nếu $a<0$.'}, {'s': 'Biểu thức liên hợp', 'd': 'Của $\\sqrt a-\\sqrt b$ là $\\sqrt a+\\sqrt b$ (và ngược lại).'}],
    'types': [
        {'name': 'Đưa thừa số ra ngoài căn', 'signs': 'Số dưới căn có ước là số chính phương.', 'method': ['Tách số dưới căn thành tích có thừa số chính phương.', 'Áp dụng $\\sqrt{ab}=\\sqrt a\\sqrt b$ ($a,b\\ge0$).']},
        {'name': 'Cộng trừ căn đồng dạng', 'signs': 'Các căn sau khi rút gọn cùng phần $\\sqrt{\\cdot}$.', 'method': ['Rút gọn từng căn.', 'Cộng/trừ hệ số như cộng hạng tử đồng dạng.']},
        {'name': 'Trục căn thức ở mẫu', 'signs': 'Mẫu có $\\sqrt{\\cdot}$.', 'method': ['Mẫu một căn: nhân tử và mẫu với chính căn đó.', 'Mẫu $\\sqrt a\\pm\\sqrt b$: nhân với liên hợp.']}],
    'examples': [
        ex('Đưa thừa số ra ngoài', 'Rút gọn $\\sqrt{48}$.', [('$48=16\\cdot3$.', '$16$ là số chính phương lớn nhất chia hết $48$.'), ('$\\sqrt{48}=\\sqrt{16}\\cdot\\sqrt3$.', '$\\sqrt{ab}=\\sqrt a\\sqrt b$.'), ('$=4\\sqrt3$.', '$\\sqrt{16}=4$.')], 'Máy tính: $\\sqrt{48}\\approx6{,}928$ và $4\\sqrt3\\approx6{,}928$ ✓', '$4\\sqrt3$'),
        ex('Cộng trừ căn', 'Tính $\\sqrt{12}+\\sqrt{27}-\\sqrt3$.', [('$\\sqrt{12}=2\\sqrt3$, $\\sqrt{27}=3\\sqrt3$.', 'Rút gọn từng căn.'), ('$2\\sqrt3+3\\sqrt3-\\sqrt3$.', 'Giờ cùng $\\sqrt3$.'), ('$=(2+3-1)\\sqrt3=4\\sqrt3$.', 'Cộng hệ số.')], 'Số: $3{,}464+5{,}196-1{,}732=6{,}928=4\\sqrt3$ ✓', '$4\\sqrt3$'),
        ex('Trục căn một số hạng', 'Trục căn thức: $\\dfrac1{\\sqrt3-1}$.', [('Liên hợp của $\\sqrt3-1$ là $\\sqrt3+1$.', 'Đổi dấu giữa hai số hạng.'), ('$\\dfrac{1\\cdot(\\sqrt3+1)}{(\\sqrt3-1)(\\sqrt3+1)}$.', 'Nhân cả tử và mẫu để giá trị không đổi.'), ('Mẫu $=3-1=2$, kết quả $\\dfrac{\\sqrt3+1}{2}$.', '$(a-b)(a+b)=a^2-b^2$.')], 'Số: $1/0{,}732=1{,}366$ và $(1{,}732+1)/2=1{,}366$ ✓', '$\\dfrac{\\sqrt3+1}{2}$', 'Tầng 2'),
        ex('Giá trị tuyệt đối', 'Tính $\\sqrt{(-3)^2}$.', [('$(-3)^2=9$.', 'Bình phương trước.'), ('$\\sqrt9=3$.', 'Căn số học không âm.')], 'Luôn có $\\sqrt{a^2}=|a|$; ở đây $|-3|=3$ ✓', '$3$ (không phải $-3$)', 'Tầng 2')],
    'casio': {'when': 'Kiểm tra đáp án dạng căn bằng số thập phân.', 'steps': ['Vào **Calculate**; nhập biểu thức ban đầu và đáp án của bạn riêng rẽ.', 'So hai giá trị thập phân (hoặc dùng dạng hiển thị tự nhiên nếu máy hỗ trợ).'], 'limit': 'Hai biểu thức bằng nhau ở vài chữ số thập phân chưa chắc bằng nhau tuyệt đối; cần chứng minh bằng biến đổi. Chưa thử trên máy thật.'},
    'mistakes': ['$\\sqrt{a+b}=\\sqrt a+\\sqrt b$ (sai: $\\sqrt{9+16}=5\\ne3+4$).', '$\\sqrt{a^2}=a$ mà quên $|a|$.', 'Trục căn mà chỉ nhân mẫu.', 'Quên điều kiện biểu thức dưới căn $\\ge0$.'],
    'practice': {
        'Tầng 1 – Mất gốc': [pr('Rút gọn $\\sqrt{50}$', '$5\\sqrt2$', '$\\sqrt{25\\cdot2}$.'), pr('Tính $\\sqrt8\\cdot\\sqrt2$', '$4$', '$\\sqrt{16}$.'), pr('Tính $\\sqrt{45}:\\sqrt5$', '$3$', '$\\sqrt{45:5}=\\sqrt9$.')],
        'Tầng 2 – Nắm vững': [pr('Tính $\\sqrt{50}-\\sqrt{18}$', '$2\\sqrt2$', '$5\\sqrt2-3\\sqrt2$.'), pr('Tính $(\\sqrt2+1)(\\sqrt2-1)$', '$1$', '$2-1$.'), pr('Trục căn $\\dfrac6{\\sqrt5+\\sqrt2}$', '$2(\\sqrt5-\\sqrt2)$', 'Nhân liên hợp: mẫu $5-2=3$.')],
        'Tầng 3 – Luyện thi': [pr('Rút gọn $\\sqrt{7+4\\sqrt3}$', '$2+\\sqrt3$', '$7+4\\sqrt3=(2+\\sqrt3)^2$ vì $4+3+4\\sqrt3$.'), pr('Tính $\\dfrac1{\\sqrt2+1}+\\dfrac1{\\sqrt3+\\sqrt2}$', '$\\sqrt3-1$', 'Trục từng phân số: $(\\sqrt2-1)+(\\sqrt3-\\sqrt2)$.'), pr('Tìm $x$ để $\\sqrt{x-2}$ có nghĩa', '$x\\ge2$', 'Biểu thức dưới căn $\\ge0$.')]},
    'selfcheck': [{'q': '$\\sqrt{(-5)^2}$ bằng bao nhiêu và vì sao?', 'a': '$5$, vì căn bậc hai số học không âm; $\\sqrt{a^2}=|a|$.'}, {'q': 'Vì sao nhân liên hợp lại mất căn ở mẫu?', 'a': 'Vì $(\\sqrt a-\\sqrt b)(\\sqrt a+\\sqrt b)=a-b$.'}]}

# ============================================================ 5. PT BẬC HAI
def quad(a, b, c):
    D = b * b - 4 * a * c
    if D < 0: return D, []
    r = math.isqrt(D) if D >= 0 else 0
    assert r * r == D, 'Δ không chính phương'
    xs = sorted({F(-b + r, 2 * a), F(-b - r, 2 * a)})
    for x in xs: assert a * x * x + b * x + c == 0
    return D, xs
D1, r1 = quad(1, -5, 6); chk([ft(x) for x in r1], ['2', '3']); chk(D1, 1)
D2, r2 = quad(2, -3, -2); chk([ft(x) for x in r2], [r'-\frac{1}{2}', '2']); chk(D2, 25)
D3, r3 = quad(1, -2, 5); chk((D3, r3), (-16, []))
D4, r4 = quad(1, -4, 4); chk((D4, [ft(x) for x in r4]), (0, ['2']))
D5, r5 = quad(1, 1, -6); chk([ft(x) for x in r5], ['-3', '2'])
D6, r6 = quad(2, -5, 2); chk([ft(x) for x in r6], [r'\frac{1}{2}', '2'])
D7, r7 = quad(3, -1, -2); chk([ft(x) for x in r7], [r'-\frac{2}{3}', '1'])
D8, r8 = quad(1, 1, 1); chk((D8, r8), (-3, []))
assert 5 ** 2 - 2 * 6 == 13                              # x1²+x2² = s²-2p
for m, n in ((0, 2), (1, 1), (2, 0)):                    # x²-2x+m: Δ'=1-m
    assert (1 - m > 0) == (n == 2) and (1 - m == 0) == (n == 1) and (1 - m < 0) == (n == 0)
assert quad(1, -3, 2)[1] == [F(1), F(2)] and 1 + 2 == 3 and 1 * 2 == 2
L['g10-pt-bac-hai'] = {
    'prereq': ['Giải phương trình bậc nhất.', 'Hằng đẳng thức và phân tích đa thức thành nhân tử.', 'Căn bậc hai: $\\sqrt{25}=5$.'],
    'intro': ['Phương trình bậc hai có dạng $ax^2+bx+c=0$ với $a\\ne0$. Vì sao cần $a\\ne0$? Nếu $a=0$ thì còn $bx+c=0$ – chỉ là phương trình bậc nhất.', '**Biệt thức** $\\Delta=b^2-4ac$ cho biết có bao nhiêu nghiệm thực mà *chưa cần giải*: $\\Delta>0$ hai nghiệm phân biệt, $\\Delta=0$ nghiệm kép, $\\Delta<0$ vô nghiệm (trong tập số thực).', 'Công thức nghiệm đến từ việc "hoàn thiện bình phương": $ax^2+bx+c=0\\iff\\left(x+\\dfrac b{2a}\\right)^2=\\dfrac{\\Delta}{4a^2}$. Từ đây thấy ngay $\\Delta<0$ thì vế phải âm, không có $x$ thực nào bình phương lên ra số âm.', '**Định lý Viète:** nếu có hai nghiệm $x_1,x_2$ thì $x_1+x_2=-\\dfrac ba$, $x_1x_2=\\dfrac ca$. Dùng để nhẩm nghiệm và tính biểu thức đối xứng mà không cần tìm nghiệm.'],
    'symbols': [{'s': '$a,b,c$', 'd': 'Hệ số: $a$ đi với $x^2$, $b$ đi với $x$, $c$ là số hạng tự do (kèm dấu).'}, {'s': '$\\Delta$', 'd': 'Đọc là "đen-ta" (delta), $\\Delta=b^2-4ac$.'}, {'s': '$\\Delta\'$', 'd': 'Khi $b=2b\'$ (hệ số $x$ chẵn): $\\Delta\'=b\'^2-ac$.'}, {'s': '$x_1,x_2$', 'd': 'Hai nghiệm của phương trình.'}],
    'types': [
        {'name': 'Giải bằng $\\Delta$', 'signs': 'Phương trình đã ở dạng $ax^2+bx+c=0$.', 'method': ['Xác định $a,b,c$ (kèm dấu).', 'Tính $\\Delta=b^2-4ac$.', 'Xét dấu $\\Delta$; nếu $\\Delta\\ge0$ thì $x=\\dfrac{-b\\pm\\sqrt\\Delta}{2a}$.', 'Thử lại nghiệm.']},
        {'name': 'Nhẩm nghiệm bằng Viète', 'signs': 'Hệ số nhỏ, $a=1$.', 'method': ['Tìm hai số có tổng $-\\dfrac ba$ và tích $\\dfrac ca$.', 'Kiểm tra bằng cách thay vào.']},
        {'name': 'Biện luận theo tham số $m$', 'signs': 'Hệ số chứa $m$; hỏi số nghiệm.', 'method': ['Lập $\\Delta$ (hoặc $\\Delta\'$) theo $m$.', 'Giải bất phương trình theo yêu cầu: $>0$, $=0$ hoặc $<0$.']}],
    'examples': [
        ex('Hai nghiệm phân biệt', 'Giải $2x^2-3x-2=0$.', [('$a=2$, $b=-3$, $c=-2$.', 'Đọc hệ số kèm dấu.'), ('$\\Delta=(-3)^2-4\\cdot2\\cdot(-2)=9+16=25$.', 'Chú ý $-4ac$ với $c$ âm ra số dương.'), ('$\\Delta>0$ nên $x=\\dfrac{3\\pm5}{4}$.', '$\\sqrt{25}=5$ và $-b=3$.'), ('$x_1=2$, $x_2=-\\dfrac12$.', '$\\dfrac{3+5}4=2$; $\\dfrac{3-5}4=-\\dfrac12$.')], 'Thay $x=2$: $8-6-2=0$ ✓; $x=-\\dfrac12$: $\\dfrac12+\\dfrac32-2=0$ ✓', '$S=\\{2;-\\dfrac12\\}$'),
        ex('Nghiệm kép', 'Giải $x^2-4x+4=0$.', [('$\\Delta=16-16=0$.', '$a=1,b=-4,c=4$.'), ('$x=\\dfrac{4}{2}=2$ (nghiệm kép).', 'Khi $\\Delta=0$, hai nghiệm trùng nhau: $-\\dfrac b{2a}$.')], 'Nhận ra $x^2-4x+4=(x-2)^2$ ✓', '$S=\\{2\\}$'),
        ex('Vô nghiệm', 'Giải $x^2-2x+5=0$.', [('$\\Delta=4-20=-16<0$.', '$a=1,b=-2,c=5$.'), ('Phương trình vô nghiệm thực.', '$\\Delta<0$.')], 'Viết $x^2-2x+5=(x-1)^2+4\\ge4>0$ nên không bao giờ bằng $0$ ✓', '$S=\\varnothing$', 'Tầng 2'),
        ex('Tham số', 'Tìm $m$ để $x^2-2x+m=0$ có hai nghiệm phân biệt.', [('$a=1$, $b\'=-1$, $c=m$.', '$b=-2$ chẵn nên dùng $\\Delta\'$.'), ('$\\Delta\'=1-m$.', '$\\Delta\'=b\'^2-ac=1-m$.'), ('Hai nghiệm phân biệt $\\iff\\Delta\'>0\\iff m<1$.', 'Giải bất phương trình bậc nhất.')], 'Thử $m=0$: $x(x-2)=0$ có hai nghiệm ✓; $m=2$: $\\Delta\'=-1<0$ ✓', '$m<1$', 'Tầng 3'),
        ex('Viète: tính không cần giải', 'Gọi $x_1,x_2$ là nghiệm $x^2-5x+6=0$. Tính $x_1^2+x_2^2$.', [('$x_1+x_2=5$, $x_1x_2=6$.', 'Viète với $a=1$.'), ('$x_1^2+x_2^2=(x_1+x_2)^2-2x_1x_2$.', 'Từ $(x_1+x_2)^2=x_1^2+2x_1x_2+x_2^2$.'), ('$=25-12=13$.', 'Thay số.')], 'Giải thật: nghiệm $2,3$; $4+9=13$ ✓', '$13$', 'Tầng 3')],
    'casio': {'when': 'Kiểm tra nghiệm; **không** thay cho trình bày $\\Delta$ trong bài tự luận.', 'steps': ['MENU → **Equation/Func** (fx-580VN X).', 'Chọn **Polynomial**, bậc $2$.', 'Nhập lần lượt $a,b,c$ rồi thực hiện để xem nghiệm.'], 'limit': 'Nghiệm vô tỉ hiện dạng căn hoặc gần đúng tùy cài đặt; nghiệm phức xuất hiện nếu $\\Delta<0$. Đối chiếu ở mức menu theo tài liệu Casio, chưa thử trên máy thật. Với phương trình chứa tham số, máy không giải được.'},
    'mistakes': ['Sai dấu $b$ hoặc $c$ khi tính $\\Delta$.', 'Quên bình phương: $b^2$ với $b=-3$ là $9$.', 'Viết $\\sqrt\\Delta$ rồi chia chỉ $2$ thay vì $2a$.', 'Dùng Viète khi chưa kiểm tra $\\Delta\\ge0$.'],
    'practice': {
        'Tầng 1 – Mất gốc': [pr('Xác định $a,b,c$ của $x^2-5x+6=0$ rồi giải', '$S=\\{2;3\\}$', '$\\Delta=25-24=1$; $x=\\dfrac{5\\pm1}{2}$.'), pr('Giải $x^2+x-6=0$', '$S=\\{-3;2\\}$', '$\\Delta=1+24=25$; $x=\\dfrac{-1\\pm5}{2}$.'), pr('Phương trình $x^2+x+1=0$ có nghiệm thực không?', 'Không ($\\Delta=-3<0$)', '$\\Delta=1-4=-3$.')],
        'Tầng 2 – Nắm vững': [pr('Giải $2x^2-5x+2=0$', '$S=\\{\\dfrac12;2\\}$', '$\\Delta=25-16=9$; $x=\\dfrac{5\\pm3}{4}$.'), pr('Giải $3x^2-x-2=0$', '$S=\\{-\\dfrac23;1\\}$', '$\\Delta=1+24=25$; $x=\\dfrac{1\\pm5}{6}$.'), pr('Giải $x^2-4x+4=0$', '$S=\\{2\\}$', '$\\Delta=0$.')],
        'Tầng 3 – Luyện thi': [pr('$x_1,x_2$ là nghiệm $x^2-5x+6=0$. Tính $x_1^2+x_2^2$', '$13$', '$s^2-2p=25-12$.'), pr('Tìm $m$ để $x^2-2x+m=0$ vô nghiệm', '$m>1$', '$\\Delta\'=1-m<0$.'), pr('Tìm $m$ để $x^2-2x+m=0$ có nghiệm kép', '$m=1$', '$\\Delta\'=0$.')]},
    'selfcheck': [{'q': 'Vì sao điều kiện là $a\\ne0$?', 'a': 'Nếu $a=0$ phương trình không còn là bậc hai.'}, {'q': '$\\Delta<0$ nghĩa là gì?', 'a': 'Không có nghiệm thực.'}, {'q': 'Viète cho gì?', 'a': 'Tổng $-\\dfrac ba$ và tích $\\dfrac ca$ của hai nghiệm.'}]}

# ============================================================ 6. HÀM BẬC HAI
def vertex(a, b, c):
    xv = F(-b, 2 * a); yv = a * xv * xv + b * xv + c
    assert yv == F(-(b * b - 4 * a * c), 4 * a)
    return xv, yv
v1 = vertex(1, -4, 3); chk((ft(v1[0]), ft(v1[1])), ('2', '-1'))
v2 = vertex(-1, 2, 3); chk((ft(v2[0]), ft(v2[1])), ('1', '4'))
v3 = vertex(-2, 4, 1); chk((ft(v3[0]), ft(v3[1])), ('1', '3'))
v4 = vertex(1, -6, 11); chk((ft(v4[0]), ft(v4[1])), ('3', '2'))
assert quad(1, -4, 3)[1] == [1, 3] and quad(-1, 2, 3)[1] == [-1, 3]
L['g10-ham-bac-hai'] = {
    'prereq': ['Giải phương trình bậc hai.', 'Tọa độ điểm trên mặt phẳng Oxy; vẽ đồ thị hàm bậc nhất.', 'Tính giá trị hàm số: thay $x$ để tìm $y$.'],
    'intro': ['Hàm số bậc hai: $y=ax^2+bx+c$ ($a\\ne0$). Đồ thị là một đường **parabol** đối xứng qua một đường thẳng đứng gọi là *trục đối xứng*.', '**Dấu của $a$ quyết định hướng:** $a>0$ bề lõm hướng lên (có điểm thấp nhất – giá trị nhỏ nhất); $a<0$ bề lõm hướng xuống (có điểm cao nhất – giá trị lớn nhất).', '**Đỉnh** là điểm đổi chiều của parabol: $I\\left(-\\dfrac b{2a};\\,-\\dfrac\\Delta{4a}\\right)$. Trục đối xứng là $x=-\\dfrac b{2a}$. Mẹo nhớ: tính $x_I$ trước, rồi **thay vào hàm** để lấy $y_I$ – cách này không cần nhớ công thức thứ hai.'],
    'symbols': [{'s': '$I(x_I;y_I)$', 'd': 'Tọa độ đỉnh parabol.'}, {'s': 'Giao Ox', 'd': 'Nghiệm của $ax^2+bx+c=0$ (đặt $y=0$).'}, {'s': 'Giao Oy', 'd': 'Điểm $(0;c)$ (đặt $x=0$).'}],
    'types': [
        {'name': 'Tìm đỉnh, trục đối xứng, giao điểm', 'signs': 'Đề cho $y=ax^2+bx+c$ và hỏi tọa độ đặc biệt.', 'method': ['Tính $x_I=-\\dfrac b{2a}$.', 'Thay vào hàm để tính $y_I$.', 'Giao Ox: giải $y=0$; giao Oy: $(0;c)$.']},
        {'name': 'Giá trị lớn nhất/nhỏ nhất trên $\\mathbb R$', 'signs': 'Hỏi GTNN hoặc GTLN của hàm bậc hai.', 'method': ['Nếu $a>0$ thì GTNN $=y_I$ tại $x_I$; nếu $a<0$ thì GTLN $=y_I$.']}],
    'examples': [
        ex('Đỉnh và giao điểm', 'Cho $y=x^2-4x+3$. Tìm đỉnh, giao với hai trục.', [('$a=1>0$: bề lõm hướng lên.', 'Xác định hướng.'), ('$x_I=-\\dfrac{-4}{2\\cdot1}=2$.', 'Công thức $-\\dfrac b{2a}$.'), ('$y_I=2^2-4\\cdot2+3=-1$, đỉnh $I(2;-1)$.', 'Thay $x_I$ vào hàm.'), ('Giao Oy: $(0;3)$. Giao Ox: $x^2-4x+3=0\\Rightarrow x=1$ hoặc $x=3$.', 'Đặt $x=0$ và $y=0$.')], 'Đối xứng: $1$ và $3$ cách đều $x=2$ ✓; $y(1)=0$, $y(3)=0$ ✓', '$I(2;-1)$; Ox: $(1;0),(3;0)$; Oy: $(0;3)$'),
        ex('Hệ số $a$ âm', 'Cho $y=-x^2+2x+3$. Tìm đỉnh và GTLN.', [('$a=-1<0$: bề lõm hướng xuống.', 'Có GTLN.'), ('$x_I=-\\dfrac{2}{2\\cdot(-1)}=1$.', 'Chú ý dấu.'), ('$y_I=-1+2+3=4$.', 'Thay vào.')], 'Nghiệm: $-1$ và $3$, trung điểm $1$ ✓', '$I(1;4)$, GTLN $=4$ tại $x=1$', 'Tầng 2'),
        ex('Tìm GTNN', 'Tìm GTNN của $y=x^2-6x+11$.', [('$a=1>0$ nên có GTNN tại đỉnh.', 'Hướng lên.'), ('$x_I=3$, $y_I=9-18+11=2$.', 'Thay vào.')], 'Viết $y=(x-3)^2+2\\ge2$ ✓', 'GTNN $=2$ tại $x=3$', 'Tầng 3')],
    'casio': {'when': 'Tính nhanh $y$ tại một giá trị $x$ để kiểm tra điểm trên parabol.', 'steps': ['Dùng **Calculate** với biểu thức đã thay $x$, hoặc chức năng bảng giá trị (Table) nếu máy có.'], 'limit': 'Bảng giá trị chỉ cho một số điểm, không tự chứng minh đỉnh. Chưa thử trên máy thật.'},
    'mistakes': ['Quên dấu trừ: $x_I=-\\dfrac b{2a}$.', 'Tính sai $y_I$ khi $x_I$ âm hoặc phân số.', 'Nhầm $a<0$ có GTNN.', 'Nhầm giao Ox với giao Oy.'],
    'practice': {
        'Tầng 1 – Mất gốc': [pr('Parabol $y=2x^2-3x+1$ bề lõm hướng nào?', 'Hướng lên ($a=2>0$)', 'Nhìn dấu $a$.'), pr('Giao Oy của $y=x^2-4x+3$', '$(0;3)$', 'Đặt $x=0$.')],
        'Tầng 2 – Nắm vững': [pr('Đỉnh của $y=-2x^2+4x+1$', '$I(%s;%s)$' % (ft(v3[0]), ft(v3[1])), '$x_I=-\\dfrac{4}{-4}=1$; $y_I=-2+4+1=3$.'), pr('Đỉnh của $y=-x^2+2x+3$', '$I(%s;%s)$' % (ft(v2[0]), ft(v2[1])), '$x_I=1$, $y_I=4$.')],
        'Tầng 3 – Luyện thi': [pr('GTNN của $y=x^2-6x+11$', '$%s$' % ft(v4[1]), '$(x-3)^2+2$.'), pr('Tìm $m$ để parabol $y=x^2-2x+m$ cắt trục Ox tại hai điểm phân biệt', '$m<1$', 'Hoành độ giao điểm là nghiệm $x^2-2x+m=0$; cần $\\Delta\'=1-m>0$.')]},
    'selfcheck': [{'q': 'Làm sao biết parabol có GTNN hay GTLN?', 'a': 'Xem dấu $a$: $a>0$ có GTNN, $a<0$ có GTLN.'}, {'q': 'Tìm giao với trục Ox ra sao?', 'a': 'Giải $ax^2+bx+c=0$.'}]}

meta = {'version': 1, 'status': 'authored_by_MathTutor_numeric_checked_not_teacher_reviewed', 'tiers': ['Tầng 1 – Mất gốc', 'Tầng 2 – Nắm vững', 'Tầng 3 – Luyện thi']}
js = '/* Sinh tự động bởi tools/build_lessons_v2.py – ĐỪNG sửa tay. Đáp án số được tính lại bằng chương trình; CHƯA có giáo viên rà soát. */\nwindow.MT_LESSONS_V2_META=' + json.dumps(meta, ensure_ascii=False) + ';\nwindow.MT_LESSONS_V2=' + json.dumps(L, ensure_ascii=False, indent=1) + ';\n'
open(OUT, 'w', encoding='utf-8').write(js)
print('OK', len(L), 'bài;', sum(len(v['examples']) for v in L.values()), 'ví dụ;', sum(len(x) for v in L.values() for x in v['practice'].values()), 'bài tập;', len(js), 'byte')

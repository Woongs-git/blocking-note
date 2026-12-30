"""요즘 대본을 다룰 때 대본의 글이 화면에 나오지 않게 막는다."""

import sys
import traceback


def quiet(run):
    """run을 돌린다. 오류가 나면 종류와 코드의 줄 번호만 적는다. 오류의 글에는 대본이 섞일 수 있다."""
    try:
        run()
        return 0
    except Exception as error:
        where = traceback.extract_tb(error.__traceback__)[-1]
        print(f"{type(error).__name__} ({where.name}, {where.lineno}번째 줄)", file=sys.stderr)
        return 1

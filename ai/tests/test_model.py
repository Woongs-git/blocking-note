import pytest
import torch

from script_review.model import ScriptModel, Vocab


def test_줄마다_답_세_개를_낸다():
    model = ScriptModel(50, context=True)
    assert model(torch.randint(0, 50, (2, 7, 20)), torch.zeros(2, 7, 2)).shape == (2, 7, 3)


@pytest.mark.parametrize("context", [True, False])
def test_앞뒤_줄을_읽는_모델만_옆줄에_따라_답이_달라진다(context):
    torch.manual_seed(1)
    model = ScriptModel(50, context=context).eval()
    a = torch.randint(2, 50, (1, 3, 10))
    b = a.clone()
    b[0, 0] = torch.randint(2, 50, (10,))
    same = torch.allclose(model(a, torch.zeros(1, 3, 2))[0, 1], model(b, torch.zeros(1, 3, 2))[0, 1])
    assert same is (not context)


def test_모르는_글자와_빈_줄과_긴_줄을_견딘다():
    vocab = Vocab.build(["가나", "가나"])
    chars = vocab.encode(["가힣", "", "가" * 500])
    assert chars.shape == (3, 120) and chars[0, 1] == 1
    assert torch.isfinite(ScriptModel(len(vocab), True)(chars[None], torch.zeros(1, 3, 2))).all()


def test_한_줄의_답은_채운_빈칸에_흔들리지_않는다():
    model = ScriptModel(50, context=False).eval()
    a = torch.randint(2, 50, (1, 1, 5))
    b = torch.nn.functional.pad(a, (0, 30))
    assert torch.allclose(model(a, torch.zeros(1, 1, 2)), model(b, torch.zeros(1, 1, 2)), atol=1e-6)


def test_짧은_장면_뒤에_채운_빈_줄에_흔들리지_않는다():
    model = ScriptModel(50, context=True).eval()
    a = torch.randint(2, 50, (1, 4, 5))
    b = torch.nn.functional.pad(a, (0, 0, 0, 20))
    assert torch.allclose(model(a, torch.zeros(1, 4, 2)), model(b, torch.zeros(1, 24, 2))[:, :4], atol=1e-6)


def test_이름_신호와_빈_줄_신호에_따라_답이_달라진다():
    torch.manual_seed(1)
    model = ScriptModel(50, context=False).eval()
    chars = torch.randint(2, 50, (1, 1, 5))
    nothing, named, gap = [model(chars, torch.tensor([[signs]])) for signs in ([0.0, 0.0], [1.0, 0.0], [0.0, 1.0])]
    assert not torch.allclose(nothing, named) and not torch.allclose(nothing, gap)

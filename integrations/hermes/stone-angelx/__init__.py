"""Opt-in, Matrix-only Hermes command. No account tokens, room metadata or history."""
import http.client
import json
import os
import re


def register(ctx):
    ctx.register_command('angelx', ask, description='Ask angelX one question without chat history.',
                         args_hint='<question>')


def ask(raw_args, *, platform=''):
    if platform != 'matrix':
        return 'This command is for Matrix only.'
    question = raw_args.strip()
    if not question or len(question) > 12000:
        return 'Use /angelx followed by one question (up to 12,000 characters).'
    # A profile can supply a public role description, never its private SOUL or memory.
    role = os.environ.get('STONE_ANGELX_ROLE', '').strip() or 'You are a concise guest answering one question.'
    model = os.environ.get('STONE_ANGELX_MODEL', '').strip()
    if not model:
        return 'Set STONE_ANGELX_MODEL for this profile before using /angelx.'
    body = json.dumps({'model': model, 'stream': False, 'messages': [
        {'role': 'system', 'content': role}, {'role': 'user', 'content': question}]})
    conn = http.client.HTTPConnection('127.0.0.1', 24786, timeout=165)
    try:
        conn.request('POST', '/v1/chat/completions', body, {'Content-Type': 'application/json'})
        response = conn.getresponse()
        if response.status == 429:
            return 'angelX is busy. Try again shortly.'
        if response.status == 200:
            answer = json.loads(response.read(1024 * 1024))['choices'][0]['message']['content']
            if isinstance(answer, str) and answer.strip():
                # The gateway may turn media tags, image links and local paths
                # into uploads. This independent guest can return text only.
                if re.search(r'(?i)media\s*:|!\[|file:|(?:^|[\s`"\'(])(?:~|\.{1,2})?[/\\]\S', answer):
                    return 'angelX returned media or a path. Ask for a plain text answer.'
                return answer.strip()
    except (OSError, http.client.HTTPException, KeyError, ValueError, TypeError, IndexError, RecursionError):
        pass
    finally:
        conn.close()
    return 'No angelX answer. Check the local bridge on port 24786 and the model selection.'

import os
import subprocess
import sys
import unittest
import urllib.request
from dmlocal.runtimes.recipe import RecipeRuntime
from tests import test_recipe_runtime

script = test_recipe_runtime._http_server_script
def instrumented_script(check_dependency=False):
    return script(check_dependency).replace(
        "HTTPServer(('127.0.0.1', int(sys.argv[1])), Handler).serve_forever()",
        """print('fixture boot', sys.argv[1:], flush=True)
from socketserver import TCPServer
real_bind = TCPServer.server_bind
def trace_bind(server):
    real_bind(server)
    print('fixture socket bound', server.server_address, flush=True)
TCPServer.server_bind = trace_bind
server = HTTPServer(('127.0.0.1', int(sys.argv[1])), Handler)
print('fixture listening', server.server_address, flush=True)
server.serve_forever()""")
test_recipe_runtime._http_server_script = instrumented_script

open_url = urllib.request.urlopen
def trace_url(url, *args, **kwargs):
    try:
        return open_url(url, *args, **kwargs)
    except OSError as exc:
        print("probe", url, repr(exc), flush=True)
        raise
urllib.request.urlopen = trace_url
print("proxy protocols", list(urllib.request.getproxies()), "bypass loopback", urllib.request.proxy_bypass("127.0.0.1"), flush=True)
print("runner", sys.version, os.uname().release, flush=True)
unittest.main(module=test_recipe_runtime, argv=[sys.argv[0], "-v", "RecipeRuntimeTests.test_ordered_process_startup_readiness_and_reverse_teardown"])

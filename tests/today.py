"""The one "today" for every test that uses calendar dates (statements, due dates, this month's budget): tests run on this
date, with the clock moving normally from there, so a test never expires when the real calendar moves on.
Use: from today import pin; ctx = await b.new_context(...); await pin(ctx)"""
import datetime
TODAY = datetime.datetime(2026, 12, 20, 12, 0, tzinfo=datetime.timezone(datetime.timedelta(hours=4)))
async def pin(ctx): await ctx.clock.set_system_time(TODAY)
